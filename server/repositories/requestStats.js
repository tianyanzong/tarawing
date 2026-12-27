'use strict';
// How many requests each route answered in each hour, and how. A route is written as in
// the code (`/api/readings/:id`), so no row leads to a visitor or a reading.

const COLUMNS = ['route', 'requests', 'errors', 'slow', 'total_ms', 'max_ms'];

/** Adds one lot of counts to the hour (`2026-12-27T04`). */
const add = (database, hour, rows) => database.run(
  `INSERT INTO request_stats (hour,route,requests,errors,slow,total_ms,max_ms)
   SELECT $1, * FROM UNNEST($2::text[],$3::int[],$4::int[],$5::int[],$6::bigint[],$7::int[])
   ON CONFLICT (hour,route) DO UPDATE SET
     requests=request_stats.requests+EXCLUDED.requests, errors=request_stats.errors+EXCLUDED.errors,
     slow=request_stats.slow+EXCLUDED.slow, total_ms=request_stats.total_ms+EXCLUDED.total_ms,
     max_ms=GREATEST(request_stats.max_ms,EXCLUDED.max_ms)`,
  [hour, ...COLUMNS.map((column) => rows.map((row) => row[column]))],
);

const SUMS = `COALESCE(SUM(requests),0)::int AS requests, COALESCE(SUM(errors),0)::int AS errors,
  COALESCE(SUM(slow),0)::int AS slow`;
const totalSince = (database, hour) => database.one(`SELECT ${SUMS} FROM request_stats WHERE hour>=$1`, [hour]);

/** The routes that failed or were slow, the worst first. */
const troubledSince = (database, hour, limit) => database.all(
  `SELECT route, ${SUMS}, ROUND(SUM(total_ms)/SUM(requests))::int AS average_ms, MAX(max_ms)::int AS slowest_ms
   FROM request_stats WHERE hour>=$1 GROUP BY route HAVING SUM(errors)+SUM(slow)>0
   ORDER BY SUM(errors) DESC, SUM(slow) DESC, route LIMIT $2`, [hour, limit],
);

const deleteBefore = (database, hour) => database.run('DELETE FROM request_stats WHERE hour<$1', [hour]);

module.exports = { add, deleteBefore, totalSince, troubledSince };
