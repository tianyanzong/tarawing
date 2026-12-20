'use strict';
// PostgreSQL cannot store a NUL character, so one is refused before it gets there.

/** Walks without recursion: a parsed body may be nested very deeply. */
function hasNul(value) {
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (Buffer.isBuffer(item)) continue; // a raw body (Stripe's webhook) is checked by its signature
    if (typeof item === 'string') {
      if (item.includes('\0')) return true;
    } else if (item && typeof item === 'object') {
      for (const [key, child] of Object.entries(item)) pending.push(key, child);
    }
  }
  return false;
}

/** The path and the query string arrive percent-encoded, the body already parsed. */
function rejectNul(req, res, next) {
  if (req.originalUrl.includes('%00') || hasNul(req.body)) {
    return res.status(400).json({ error: 'The request contains a character that is not allowed.' });
  }
  next();
}

module.exports = { rejectNul };
