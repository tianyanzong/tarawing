/**
 * server/middlewares/auth.js
 * requireUser/requireActive/optAuth  — end-user JWT auth.
 * requireAdmin/requirePerm            — admin JWT + permission-domain RBAC.
 * authRateLimit                       — attempts per address, and per account from one address.
 * mailRateLimit                       — links sent to one mailbox.
 */
'use strict';
const { db } = require('../db');
const settingsRepo = require('../repositories/settings');
const { ah } = require('../utils/http');
const { addressKey } = require('../utils/proxy');
const { sessionToken } = require('../utils/sessionCookie');
const { readClaims } = require('../utils/signInTokens');
const { parsePerms } = require('../domain/adminPermissions');
const { attemptDelayMs } = require('../domain/signInDelay');
const { allow: rateLimit, count, forget } = require('../services/rateLimitService');

const now = () => new Date().toISOString();

/** False once the password has changed. Tokens without a version count as 0. */
const isCurrent = (claims, user) => (claims.ver || 0) === (user.token_version || 0);
// Longer than a deletion takes. One cut off by a restart leaves the mark, which then no longer counts.
const DELETING_MS = 2 * 60 * 1000;
const isBeingDeleted = (user) => Boolean(user.deleting_at) && Date.now() - Date.parse(user.deleting_at) < DELETING_MS;
// The admin list shows when somebody was last here; to the minute is not needed.
const SEEN_LATELY_MS = 5 * 60 * 1000;
const wasSeenLately = (user) => Date.now() - Date.parse(user.last_active) < SEEN_LATELY_MS;
const isSuspended = (user) => ['banned_temp', 'banned_perm'].includes(user.role);

// The list of devices shows a day, so an hour is close enough.
const SESSION_SEEN_MS = 60 * 60 * 1000;

/** The account a token names and, when it names a sign-in, when that was last used. */
const findSignedIn = (columns, claims) => db.one(
  `SELECT ${columns}, s.last_seen_at AS session_seen_at
   FROM users u LEFT JOIN user_sessions s ON s.id=$2 AND s.user_id=u.id WHERE u.id=$1`, [claims.id, claims.sid || null],
);
/** A token without a sign-in is from before they were kept, and works until it runs out. */
const isEnded = (claims, user) => Boolean(claims.sid) && !user.session_seen_at;

// In every check below only the token or the account itself can refuse a
// sign-in. A failed database call rejects and is answered as a server error.

/** The user named by the request's token, or null after answering 401. Notes the sign-in as `req.session`. */
async function readUser(req, res) {
  const token = sessionToken(req, 'user');
  if (!token) {
    res.status(401).json({ error: 'Please sign in first.' });
    return null;
  }
  const expired = () => {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return null;
  };
  const claims = readClaims(token, 'user');
  if (!claims) return expired();
  const found = await findSignedIn('u.*', claims);
  if (!found) {
    res.status(401).json({ error: 'Account not found.' });
    return null;
  }
  if (!isCurrent(claims, found) || isEnded(claims, found)) return expired();
  const { session_seen_at: seenAt, ...user } = found;
  req.session = { id: claims.sid || null, seenAt };
  return user;
}

const requireUser = ah(async (req, res, next) => {
  const user = await readUser(req, res);
  if (!user) return;
  req.user = user;
  next();
});

const requireActive = ah(async (req, res, next) => {
  const user = await readUser(req, res);
  if (!user) return;
  req.user = user;
  if (isSuspended(user)) {
    res.status(403).json({ error: 'This account has been suspended.' });
    return;
  }
  if (isBeingDeleted(user)) {
    res.status(409).json({ error: 'This account is being deleted.' });
    return;
  }
  if (!wasSeenLately(user)) await db.run('UPDATE users SET last_active=$1 WHERE id=$2', [now(), user.id]);
  const { id: sessionId, seenAt } = req.session;
  if (sessionId && Date.now() - Date.parse(seenAt) >= SESSION_SEEN_MS) {
    await db.run('UPDATE user_sessions SET last_seen_at=$1 WHERE id=$2', [now(), sessionId]);
  }
  next();
});

// No usable token is fine here: the visitor carries on anonymously, and so
// does a suspended account.
const optAuth = ah(async (req, _res, next) => {
  const claims = readClaims(sessionToken(req, 'user'), 'user');
  if (claims) {
    const user = await findSignedIn('u.id, u.token_version, u.role', claims);
    if (user && isCurrent(claims, user) && !isEnded(claims, user) && !isSuspended(user)) req.uid = claims.id;
  }
  next();
});

/** The enabled admin named by the request's token, or null. */
async function resolveAdmin(req) {
  const claims = readClaims(sessionToken(req, 'admin'), 'admin');
  if (!claims) return null;
  const row = await db.one('SELECT * FROM admins WHERE id=$1', [claims.id]);
  if (!row || row.status !== 'enabled' || !isCurrent(claims, row)) return null;
  // Once two-step sign-in is required, a password-only sign-in stops working.
  if (!claims.mfa && (await settingsRepo.getAdminSecurity(db)).requireTwoFactor) return null;
  return {
    id: row.id, username: row.username, role: row.role, permissions: parsePerms(row.permissions),
    isSuper: row.role === 'super', twoFactor: Boolean(claims.mfa),
  };
}

/** Admits the admins `allowed` accepts: others get 401, or 403 with `refusal`. */
function adminGuard(allowed, refusal) {
  return ah(async (req, res, next) => {
    const admin = await resolveAdmin(req);
    if (!admin) return res.status(401).json({ error: 'Admin authentication required.' });
    req.admin = admin;
    if (!allowed(admin)) return res.status(403).json({ error: refusal });
    next();
  });
}

const requireAdmin = adminGuard(() => true);
const requireSuper = adminGuard((admin) => admin.isSuper, 'Super admin only.');

function requirePerm(domain) {
  const domains = Array.isArray(domain) ? domain : [domain];
  return adminGuard(
    (admin) => admin.isSuper || domains.some((d) => admin.permissions.includes(d)),
    'Insufficient permissions for this module.',
  );
}

// The counters are shared and kept in PostgreSQL (see rateLimitService).
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const tooManyAttempts = (res) => res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' });
const visitor = (req) => addressKey(req.ip || req.socket?.remoteAddress);
const text = (value) => (typeof value === 'string' ? value.trim().toLowerCase().slice(0, 254) : '');

/**
 * The accounts a sign-in names, and how many attempts at each one address has. Both
 * fields count: the body is not checked yet, so one could be there to hide the other.
 */
function namedAccounts(req) {
  const [email, username] = [text(req.body?.email), text(req.body?.username)];
  return [
    ...(email ? [{ key: `email:${email}`, max: 8 }] : []),
    ...(username ? [{ key: `admin:${username}`, max: 10 }] : []),
  ];
}

/**
 * Refuses an address that keeps trying. An account's attempts are counted for each
 * address, so failing on purpose locks nobody else out of it; attempts at it from
 * everywhere together only make each one wait.
 */
const authRateLimit = ah(async (req, res, next) => {
  if (!(await rateLimit(`ip:${visitor(req)}`, 20, AUTH_WINDOW_MS))) return tooManyAttempts(res);
  let delay = 0;
  for (const account of namedAccounts(req)) {
    if (!(await rateLimit(`${account.key}|${visitor(req)}`, account.max, AUTH_WINDOW_MS))) return tooManyAttempts(res);
    delay = Math.max(delay, attemptDelayMs(await count(account.key, AUTH_WINDOW_MS)));
  }
  if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  next();
});

/** After a completed sign-in. The address keeps its own count, or one good account would buy endless guesses. */
async function clearAttempts(req) {
  for (const account of namedAccounts(req)) {
    await forget(`${account.key}|${visitor(req)}`);
    await forget(account.key);
  }
}

/** Links by email: a mailbox gets only a few, whoever asks. Signing in has its own count. */
const mailRateLimit = ah(async (req, res, next) => {
  const email = text(req.body?.email);
  if (!(await rateLimit(`ip:${visitor(req)}`, 20, AUTH_WINDOW_MS))
    || (email && !(await rateLimit(`mail:${email}`, 8, AUTH_WINDOW_MS)))) return tooManyAttempts(res);
  next();
});

module.exports = {
  requireUser, requireActive, optAuth,
  requireAdmin, requirePerm, requireSuper, authRateLimit, clearAttempts,
  mailRateLimit, rateLimit,
};
