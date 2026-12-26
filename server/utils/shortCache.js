'use strict';
// One reading of something slow to change, shared for a moment by everybody who only shows it.

/** `recent()` gives what `load` gave less than `keepMs` ago; `forget()` is for whoever changed it. */
function shortCache(load, keepMs) {
  let kept = null;

  /** To look at, never to change: everybody gets the same object. */
  function recent() {
    if (kept && Date.now() < kept.until) return kept.reading;
    const mine = { until: Date.now() + keepMs, reading: load() };
    mine.reading.catch(() => { if (kept === mine) kept = null; });
    kept = mine;
    return mine.reading;
  }

  /** Also drops a reading under way, which may have begun before the change. */
  function forget() {
    kept = null;
  }

  return { forget, recent };
}

module.exports = { shortCache };
