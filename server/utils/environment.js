'use strict';
// What the environment must hold before the server may start. No secret has a
// built-in value: one in the source is known to everyone who can read it.
const MIN_SECRET = 32;
const MIN_ADMIN_PASSWORD = 12;
// Values that were built in once, so a copy may still be in use somewhere.
const KNOWN = new Set(['tarawing-secret-change-in-production', 'tarawing-admin-2026']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const isPlaceholder = (value) => value.includes('CHANGE') || KNOWN.has(value);

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set. Set it in server/.env.');
  return secret;
}

/** Why demo data must not be written to this database, or null. */
function demoDataProblem(env) {
  try {
    const url = new URL(env.DATABASE_URL);
    if (LOCAL_HOSTS.has(url.hostname) || url.pathname.endsWith('_test')) return null;
  } catch { /* An address that cannot be read is not known to be local. */ }
  return 'SEED_DEMO_DATA=true writes demo data only to a database on this computer, or one whose name ends in _test.';
}

/** One sentence for each thing that is wrong; empty when the server may start. */
function environmentProblems(env) {
  const problems = [];
  const secret = env.JWT_SECRET || '';
  if (env.NODE_ENV !== 'production') {
    if (!secret) problems.push('JWT_SECRET is not set. Set it in server/.env.');
    if (env.SEED_DEMO_DATA === 'true' && demoDataProblem(env)) problems.push(demoDataProblem(env));
    return problems;
  }
  if (isPlaceholder(secret) || secret.length < MIN_SECRET) {
    problems.push(`Production requires a random JWT_SECRET of at least ${MIN_SECRET} characters.`);
  }
  const settingsKey = env.SETTINGS_ENCRYPTION_KEY || '';
  if (isPlaceholder(settingsKey)) problems.push('Production requires a real SETTINGS_ENCRYPTION_KEY, or none.');
  const adminToken = env.ADMIN_TOKEN || '';
  if (isPlaceholder(adminToken) || adminToken.length < MIN_ADMIN_PASSWORD) {
    problems.push(`Production requires a real ADMIN_TOKEN of at least ${MIN_ADMIN_PASSWORD} characters.`);
  }
  if (env.DB_REINIT === 'true') problems.push('DB_REINIT=true is not allowed in production.');
  if (env.SEED_DEMO_DATA === 'true') problems.push('SEED_DEMO_DATA=true is not allowed in production.');
  return problems;
}

/**
 * A short SETTINGS_ENCRYPTION_KEY is not refused: replacing it makes the stored keys
 * unreadable, and a short old JWT_SECRET has to move there to keep them readable.
 */
function environmentWarnings(env) {
  const settingsKey = env.SETTINGS_ENCRYPTION_KEY || '';
  return env.NODE_ENV === 'production' && settingsKey && settingsKey.length < MIN_SECRET
    ? [`SETTINGS_ENCRYPTION_KEY is shorter than ${MIN_SECRET} characters. See the README before changing it.`]
    : [];
}

module.exports = { demoDataProblem, environmentProblems, environmentWarnings, jwtSecret };
