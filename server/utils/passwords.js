'use strict';
// Passwords are hashed and compared in threads of their own: each takes a large part
// of a second, and many at once would hold up everybody else's requests.
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { HttpError } = require('./http');
const { logger } = require('./logger');
const { createWorkerPool } = require('./workerPool');

// Apart from the charts and PDFs, so nobody waits for a report to sign in.
const pool = createWorkerPool({
  file: path.join(__dirname, '..', 'workers', 'password.js'),
  size: Math.min(2, Math.max(1, os.availableParallelism() - 1)),
  maxQueue: 100,
  timeoutMs: 20000,
});

// Matches nothing. Made once, as the server starts.
const NOBODY = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);

async function run(task, input) {
  try {
    return await pool.run(task, input);
  } catch (err) {
    if (!['POOL_BUSY', 'POOL_TIMEOUT'].includes(err.code)) throw err;
    logger.warn('Password work refused or stopped', { task, code: err.code });
    throw new HttpError(503, 'The site is busy right now. Please try again in a moment.');
  }
}

const hashPassword = (password) => run('hash', { password });
const comparePassword = (password, hash) => run('compare', { password, hash });

/** Takes as long when there is no such account, so the time does not tell which exist. */
async function passwordMatches(password, account) {
  const matches = await comparePassword(password, account?.password || NOBODY);
  return Boolean(account) && matches;
}

module.exports = { closePasswordWorkers: pool.close, comparePassword, hashPassword, passwordMatches };
