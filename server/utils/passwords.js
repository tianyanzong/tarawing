'use strict';
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// Matches nothing. Made once, as the server starts.
const NOBODY = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);

/** Takes as long when there is no such account, so the time does not tell which exist. */
async function passwordMatches(password, account) {
  const matches = await bcrypt.compare(password, account?.password || NOBODY);
  return Boolean(account) && matches;
}

module.exports = { passwordMatches };
