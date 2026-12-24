'use strict';
// The cookie that says who is signed in. Page scripts cannot read it, so a script
// that gets into a page cannot carry the sign-in away.
const COOKIES = { user: 'tarawing_user', admin: 'tarawing_admin' };
const CLIENT_HEADER = 'x-tarawing-client';
const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

const isProduction = () => process.env.NODE_ENV === 'production';
// `__Host-`: browsers take it only over HTTPS and only from this very host, so a
// neighbour under the same domain cannot plant one.
const cookieName = (kind) => (isProduction() ? `__Host-${COOKIES[kind]}` : COOKIES[kind]);
const options = () => ({ httpOnly: true, sameSite: 'strict', secure: isProduction(), path: '/' });

/** When a token ends, in milliseconds. */
const expiryOf = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).exp * 1000;

/**
 * Moves the token of a service's answer into the cookie. The page gets the rest and
 * `expiresAt`: it needs to know that somebody is signed in, not the token.
 */
function setSession(res, kind, { token, ...answer }) {
  if (!token) return answer;
  const expiresAt = expiryOf(token);
  res.cookie(cookieName(kind), token, { ...options(), expires: new Date(expiresAt) });
  return { ...answer, expiresAt };
}

const clearSession = (res, kind) => res.clearCookie(cookieName(kind), options());

/**
 * The request's token, or ''. Browsers add cookies to requests other sites start,
 * so anything but reading also needs a header that only our own pages can send:
 * `SameSite` alone would let through a neighbour under the same domain.
 */
function sessionToken(req, kind) {
  if (!READS.has(req.method) && !req.headers[CLIENT_HEADER]) return '';
  const prefix = `${cookieName(kind)}=`;
  const found = (req.headers.cookie || '').split('; ').find((part) => part.startsWith(prefix));
  return found ? found.slice(prefix.length) : '';
}

module.exports = { clearSession, cookieName, sessionToken, setSession };
