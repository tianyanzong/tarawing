/**
 * server/middlewares/auth.js
 * requireUser/requireActive/optAuth  — end-user JWT auth.
 * requireAdmin/requirePerm            — admin JWT + permission-domain RBAC.
 * authRateLimit                       — per-IP + per-email limiter on auth endpoints.
 */
'use strict';
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const { ah } = require('../utils/http');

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
function signAdminToken(admin) {
  return jwt.sign({ kind: 'admin', id: admin.id, username: admin.username, role: admin.role }, JWT_SECRET, { expiresIn: '12h' });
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
  if (['banned_temp', 'banned_perm'].includes(user.role)) {
    res.status(403).json({ error: 'This account has been suspended.' });
    return;
  }
  await db.run('UPDATE users SET last_active=$1 WHERE id=$2', [now(), user.id]);
  next();
});

// No usable token is fine here: the visitor carries on anonymously.
const optAuth = ah(async (req, _res, next) => {
  const claims = readClaims(bearerToken(req), 'user');
  if (claims) {
    const user = await db.one('SELECT id, token_version FROM users WHERE id=$1', [claims.id]);
    if (user && isCurrent(claims, user)) req.uid = claims.id;
  }
  next();
});

/** The enabled admin named by the request's token, or null. */
async function resolveAdmin(req) {
  const claims = readClaims(bearerToken(req), 'admin');
  if (!claims) return null;
  const row = await db.one('SELECT * FROM admins WHERE id=$1', [claims.id]);
  if (!row || row.status !== 'enabled') return null;
  return { id: row.id, username: row.username, role: row.role, permissions: parsePerms(row.permissions), isSuper: row.role === 'super' };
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

// Minimal in-memory rate limiter — fine for a single-instance deployment;
// swap for a Redis-backed limiter behind a load balancer.
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const t = Date.now();
  const b = buckets.get(key);
  if (!b || t > b.resetAt) { buckets.set(key, { count: 1, resetAt: t + windowMs }); return true; }
  if (b.count >= max) return false;
  b.count++;
  return true;
}
setInterval(() => {
  const t = Date.now();
  for (const [k, b] of buckets) if (t > b.resetAt) buckets.delete(k);
}, 10 * 60 * 1000);

function authRateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const email = (req.body?.email || '').trim().toLowerCase();
  if (!rateLimit(`ip:${ip}`, 20, 15 * 60 * 1000) || (email && !rateLimit(`email:${email}`, 8, 15 * 60 * 1000))) {
    return res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' });
  }
  next();
}

module.exports = {
  signUserToken, signAdminToken, requireUser, requireActive, optAuth,
  requireAdmin, requirePerm, requireSuper, resolveAdmin, authRateLimit, rateLimit, parsePerms, ADMIN_PERMS,
};
