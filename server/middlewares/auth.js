/**
 * server/middlewares/auth.js
 * requireUser/requireActive/optAuth  — end-user JWT auth.
 * requireAdmin/requirePerm            — admin JWT + permission-domain RBAC.
 * authRateLimit                       — attempts per address, and per account from one address.
 * mailRateLimit                       — links sent to one mailbox.
 */
'use strict';
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const settingsRepo = require('../repositories/settings');
const { ah } = require('../utils/http');
const { addressKey } = require('../utils/proxy');
const { sessionToken } = require('../utils/sessionCookie');
const { jwtSecret } = require('../utils/environment');
const { attemptDelayMs } = require('../domain/signInDelay');
const { allow: rateLimit, count, forget } = require('../services/rateLimitService');

const ADMIN_PERMS = ['users', 'orders', 'readings', 'consults', 'settings', 'content'];
const now = () => new Date().toISOString();

function parsePerms(raw) {
  try { const a = JSON.parse(raw || '[]'); return Array.isArray(a) ? a.filter((x) => ADMIN_PERMS.includes(x)) : []; }
  catch { return []; }
}

function signUserToken(user) {
  return jwt.sign(
    { kind: 'user', id: user.id, ver: user.token_version || 0 }, jwtSecret(), { expiresIn: '30d' },
  );
}
/** False once the password has changed. Tokens without a version count as 0. */
const isCurrent = (claims, user) => (claims.ver || 0) === (user.token_version || 0);
// Longer than a deletion takes. One cut off by a restart leaves the mark, which then no longer counts.
const DELETING_MS = 2 * 60 * 1000;
const isBeingDeleted = (user) => Boolean(user.deleting_at) && Date.now() - Date.parse(user.deleting_at) < DELETING_MS;
// The admin list shows when somebody was last here; to the minute is not needed.
const SEEN_LATELY_MS = 5 * 60 * 1000;
const wasSeenLately = (user) => Date.now() - Date.parse(user.last_active) < SEEN_LATELY_MS;
const isSuspended = (user) => ['banned_temp', 'banned_perm'].includes(user.role);
/** `twoFactor` marks a sign-in that also proved a one-time code. */
function signAdminToken(admin, { twoFactor = false } = {}) {
  return jwt.sign({
    kind: 'admin', id: admin.id, username: admin.username, role: admin.role, ver: admin.token_version || 0,
    ...(twoFactor ? { mfa: true } : {}),
  }, jwtSecret(), { expiresIn: '12h' });
}

/** The claims of a valid token of this kind, else null. */
function readClaims(token, kind) {
  const secret = jwtSecret();
  try {
    const claims = jwt.verify(token, secret);
    return claims?.kind === kind ? claims : null;
  } catch { return null; }
}

// In every check below only the token or the account itself can refuse a
// sign-in. A failed database call rejects and is answered as a server error.

/** The user named by the request's token, or null after answering 401. */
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
  const user = await db.one('SELECT * FROM users WHERE id=$1', [claims.id]);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return null;
  }
  return isCurrent(claims, user) ? user : expired();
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
  next();
});

// No usable token is fine here: the visitor carries on anonymously, and so
// does a suspended account.
const optAuth = ah(async (req, _res, next) => {
  const claims = readClaims(sessionToken(req, 'user'), 'user');
  if (claims) {
    const user = await db.one('SELECT id, token_version, role FROM users WHERE id=$1', [claims.id]);
    if (user && isCurrent(claims, user) && !isSuspended(user)) req.uid = claims.id;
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
  signUserToken, signAdminToken, requireUser, requireActive, optAuth,
  requireAdmin, requirePerm, requireSuper, resolveAdmin, authRateLimit, clearAttempts,
  mailRateLimit, rateLimit, parsePerms, ADMIN_PERMS,
};
