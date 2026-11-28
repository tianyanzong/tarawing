'use strict';

/**
 * Fisher-Yates on a copy of `items`. Every ordering is equally likely when
 * `nextInt(n)` is uniform on [0, n).
 */
function shuffle(items, nextInt) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = nextInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

module.exports = { shuffle };
