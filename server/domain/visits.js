'use strict';
// What a page view is allowed to record. Pure functions: the visitor's address and
// browser string go in, and only a coarse, non-reversible summary comes out.
const crypto = require('node:crypto');

/** Raw rows are kept for this many whole days, then only the daily totals remain. */
const RAW_DAYS = 30;

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python-requests|httpclient/i;
// An id or token inside a path: long, URL-safe, and with a digit in it, which a
// readable slug such as "major-arcana-briefly" does not have.
const TOKEN_SEGMENT = /^(?=.*\d)[A-Za-z0-9_-]{20,}$/;
const PATH_CHARS = /^\/[A-Za-z0-9\-._~/]*$/;

/** The UTC day, `YYYY-MM-DD`, of an ISO timestamp. */
const dayOf = (iso) => String(iso).slice(0, 10);

/** The day `days` before `day`. */
function shiftDay(day, days) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * A path as it is counted, or null when it must not be recorded: admin and API
 * pages, and anything that is not a plain path. Readings and share links are
 * counted by their route, never by the id in the address.
 */
function normalizePath(raw) {
  const path = String(raw || '').split(/[?#]/)[0];
  if (path.length > 200 || !PATH_CHARS.test(path) || path.includes('//')) return null;
  if (/^\/(admin|api)(\/|$)/.test(path)) return null;
  const segments = path.split('/').filter(Boolean);
  if (segments[0] === 'readings' && segments.length > 1) return '/readings/:id';
  if (segments[0] === 'share' && segments.length > 1) return '/share/:key';
  const kept = segments.map((segment) => (TOKEN_SEGMENT.test(segment) ? ':id' : segment));
  return `/${kept.join('/')}`;
}

/** Only the host of the page the visitor came from, and never the site itself. */
function referrerHost(raw, ownHost) {
  try {
    const host = new URL(String(raw)).hostname.toLowerCase().replace(/^www\./, '');
    const own = String(ownHost || '').split(':')[0].toLowerCase().replace(/^www\./, '');
    if (!host || host === own || host.length > 100) return null;
    return host;
  } catch {
    return null;
  }
}

const isBot = (userAgent) => !userAgent || BOT.test(userAgent);

function deviceOf(userAgent) {
  const ua = String(userAgent || '');
  if (/ipad|tablet|kindle|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) return 'tablet';
  return /mobi|iphone|ipod|android/i.test(ua) ? 'mobile' : 'desktop';
}

/**
 * Tells two views of the same day by the same browser apart without keeping the
 * address. The day is part of the key, so the same person cannot be followed from
 * one day to the next.
 */
function visitorId(secret, day, ip, userAgent) {
  return crypto.createHmac('sha256', secret).update(`${day}|${ip}|${userAgent}`).digest('hex').slice(0, 16);
}

module.exports = {
  RAW_DAYS, dayOf, deviceOf, isBot, normalizePath, referrerHost, shiftDay, visitorId,
};
