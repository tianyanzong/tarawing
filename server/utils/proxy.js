'use strict';
// How many reverse proxies sit in front of Express, so `req.ip` is the visitor's
// address and not the proxy's. The deployment has one (Nginx, which appends the
// address it saw to X-Forwarded-For); a client can forge the entries before it, so
// only that last, proxy-added one is believed.
const { isIPv6 } = require('net');

const DEFAULT_HOPS = 1;
const MAX_HOPS = 5;

/** The number of trusted proxies from `TRUST_PROXY` (0 = none, e.g. when Express is reached directly). */
function trustedProxyHops(value) {
  if (value === undefined || value === null || String(value).trim() === '') return DEFAULT_HOPS;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return DEFAULT_HOPS;
  return Math.min(Number(text), MAX_HOPS);
}

/** The first four groups of an IPv6 address: one home or server is given at least that much. */
function networkOf(address) {
  const [head, tail] = address.split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(':') : [];
    while (groups.length + rest.length < 8) groups.push('0');
    groups.push(...rest);
  }
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
}

/**
 * What a limit counts for this address. An IPv6 visitor can use any address of
 * their /64 network, so the network is counted.
 */
function addressKey(address) {
  if (!address) return 'unknown';
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '');
  return isIPv6(plain) ? networkOf(plain) : plain;
}

module.exports = { DEFAULT_HOPS, MAX_HOPS, addressKey, trustedProxyHops };
