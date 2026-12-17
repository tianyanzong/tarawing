/**
 * server/middlewares/auth.js
 * requireUser/requireActive/optAuth  — end-user JWT auth.
 * requireAdmin/requirePerm            — admin JWT + permission-domain RBAC.
 * authRateLimit                       — per-IP + per-email limiter on auth endpoints.
 */
'use strict';
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const settingsRepo = require('../repositories/settings');
const { ah } = require('../utils/http');
const { allow: rateLimit } = require('../services/rateLimitService');

const JWT_SECRET = process.env.JWT_SECRET || 'tarawing-secret-change-in-production';
const ADMIN_PERMS = ['users', 'orders', 'readings', 'consults', 'settings', 'content'];
const now = () => new Date().toISOString();

function parsePerms(raw) {
  try { const a = JSON.parse(raw || '[]'); return Array.isArray(a) ? a.filter((x) => ADMIN_PERMS.includes(x)) : []; }
  catch { return []; }
}

function signUserToken(user) {
  return jwt.sign(
    { kind: 'user', id: user.id, ver: user.token_version || 0 }, JWT_SECRET, { expiresIn: '30d' },
  );
}
/** False once the password has changed. Tokens without a version count as 0. */
const isCurrent = (claims, user) => (claims.ver || 0) === (user.token_version || 0);
const isSuspended = (user) => ['banned_temp', 'banned_perm'].includes(user.role);
/** `twoFactor` marks a sign-in that also proved a one-time code. */
function signAdminToken(admin, { twoFactor = false } = {}) {
  return jwt.sign({
    kind: 'admin', id: admin.id, username: admin.username, role: admin.role, ver: admin.token_version || 0,
    ...(twoFactor ? { mfa: true } : {}),
  }, JWT_SECRET, { expiresIn: '12h' });
}

const bearerToken = (req) => (req.headers.authorization || '').replace('Bearer ', '');

/** The claims of a valid token of this kind, else null. */
function readClaims(token, kind) {
  try {
    const claims = jwt.verify(token, JWT_SECRET);
    return claims?.kind === kind ? claims : null;
  } catch { return null; }
}

// In every check below only the token or the account itself can refuse a
// sign-in. A failed database call rejects and is answered as a server error.

/** The user named by the request's token, or null after answering 401. */
async function readUser(req, res) {
  const token = bearerToken(req);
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
  await db.run('UPDATE users SET last_active=$1 WHERE id=$2', [now(), user.id]);
  next();
});

// No usable token is fine here: the visitor carries on anonymously, and so
// does a suspended account.
const optAuth = ah(async (req, _res, next) => {
  const claims = readClaims(bearerToken(req), 'user');
  if (claims) {
    const user = await db.one('SELECT id, token_version, role FROM users WHERE id=$1', [claims.id]);
    if (user && isCurrent(claims, user) && !isSuspended(user)) req.uid = claims.id;
  }
  next();
});

/** The enabled admin named by the request's token, or null. */
async function resolveAdmin(req) {
  const claims = readClaims(bearerToken(req), 'admin');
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
const authRateLimit = ah(async (req, res, next) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const email = (req.body?.email || '').trim().toLowerCase();
  // Admins sign in by name, which gets its own count like an email address.
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase().slice(0, 100) : '';
  const window = 15 * 60 * 1000;
  if (!(await rateLimit(`ip:${ip}`, 20, window))
    || (email && !(await rateLimit(`email:${email}`, 8, window)))
    || (username && !(await rateLimit(`admin:${username}`, 10, window)))) {
    return res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' });
  }
  next();
});

module.exports = {
  signUserToken, signAdminToken, requireUser, requireActive, optAuth,
  requireAdmin, requirePerm, requireSuper, resolveAdmin, authRateLimit, rateLimit, parsePerms, ADMIN_PERMS,
};
