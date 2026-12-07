'use strict';
// How many reverse proxies sit in front of Express, so `req.ip` is the visitor's
// address and not the proxy's. The deployment has one (Nginx, which appends the
// address it saw to X-Forwarded-For); a client can forge the entries before it, so
// only that last, proxy-added one is believed.
const DEFAULT_HOPS = 1;
const MAX_HOPS = 5;

/** The number of trusted proxies from `TRUST_PROXY` (0 = none, e.g. when Express is reached directly). */
function trustedProxyHops(value) {
  if (value === undefined || value === null || String(value).trim() === '') return DEFAULT_HOPS;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return DEFAULT_HOPS;
  return Math.min(Number(text), MAX_HOPS);
}

module.exports = { DEFAULT_HOPS, MAX_HOPS, trustedProxyHops };
