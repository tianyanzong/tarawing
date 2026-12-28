'use strict';
// Signs and reads the sign-in tokens of customers and admins. Whether the account
// behind a token may still use it is decided in middlewares/auth.js.
const jwt = require('jsonwebtoken');
const { jwtSecret } = require('./environment');

const SESSION_DAYS = 30;

/** `sessionId` names the row in `user_sessions`; the token stops working when that row goes. */
function signUserToken(user, sessionId) {
  return jwt.sign({
    kind: 'user', id: user.id, ver: user.token_version || 0, ...(sessionId ? { sid: sessionId } : {}),
  }, jwtSecret(), { expiresIn: `${SESSION_DAYS}d` });
}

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

module.exports = { SESSION_DAYS, readClaims, signAdminToken, signUserToken };
