'use strict';
// Page views: raw rows for the last RAW_DAYS days, daily totals for ever.

const insertView = (database, view) => database.run(
  `INSERT INTO page_views (id,at,day,path,referrer,visitor,device,signed_in)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
  [view.id, view.at, view.day, view.path, view.referrer, view.visitor, view.device, view.signedIn],
);

/**
 * Writes the totals of every finished day that still has raw rows. Running it
 * again changes nothing, and it never touches today.
 */
async function rollUpFinishedDays(database, today) {
  await database.run(
    `INSERT INTO visit_daily (day,views,visitors,signed_in_views)
     SELECT day, COUNT(*)::int, COUNT(DISTINCT visitor)::int, (COUNT(*) FILTER (WHERE signed_in))::int
     FROM page_views WHERE day < $1 GROUP BY day
     ON CONFLICT (day) DO UPDATE SET views=EXCLUDED.views, visitors=EXCLUDED.visitors,
       signed_in_views=EXCLUDED.signed_in_views`,
    [today],
  );
  await database.run(
    `INSERT INTO visit_daily_pages (day,path,views,visitors)
     SELECT day, path, COUNT(*)::int, COUNT(DISTINCT visitor)::int
     FROM page_views WHERE day < $1 GROUP BY day, path
     ON CONFLICT (day,path) DO UPDATE SET views=EXCLUDED.views, visitors=EXCLUDED.visitors`,
    [today],
  );
}

/** Raw rows are removed by whole days, so a rolled-up day is never left half there. */
const pruneBefore = (database, day) => database.run('DELETE FROM page_views WHERE day < $1', [day]);

const dailyBetween = (database, from, today) => database.all(
  'SELECT day,views,visitors,signed_in_views FROM visit_daily WHERE day >= $1 AND day < $2 ORDER BY day',
  [from, today],
);

const pagesBetween = (database, from, today) => database.all(
  `SELECT path, SUM(views)::int AS views, SUM(visitors)::int AS visitors
   FROM visit_daily_pages WHERE day >= $1 AND day < $2 GROUP BY path`,
  [from, today],
);

const totalsForDay = (database, day) => database.one(
  `SELECT COUNT(*)::int AS views, COUNT(DISTINCT visitor)::int AS visitors,
          (COUNT(*) FILTER (WHERE signed_in))::int AS signed_in_views
   FROM page_views WHERE day = $1`,
  [day],
);

const pagesSince = (database, from) => database.all(
  `SELECT path, COUNT(*)::int AS views, COUNT(DISTINCT visitor)::int AS visitors
   FROM page_views WHERE day >= $1 GROUP BY path ORDER BY views DESC, path LIMIT 200`,
  [from],
);

const referrersSince = (database, from) => database.all(
  `SELECT referrer AS host, COUNT(*)::int AS views FROM page_views
   WHERE day >= $1 AND referrer IS NOT NULL GROUP BY referrer ORDER BY views DESC, referrer LIMIT 15`,
  [from],
);

const devicesSince = (database, from) => database.all(
  `SELECT device, COUNT(*)::int AS views FROM page_views
   WHERE day >= $1 GROUP BY device ORDER BY views DESC, device`,
  [from],
);

const rowsSince = (database, from, limit) => database.all(
  `SELECT at,path,referrer,device,signed_in,LEFT(visitor,6) AS visitor
   FROM page_views WHERE day >= $1 ORDER BY at DESC, id DESC LIMIT $2`,
  [from, limit],
);

module.exports = {
  dailyBetween, devicesSince, insertView, pagesBetween, pagesSince, pruneBefore,
  referrersSince, rollUpFinishedDays, rowsSince, totalsForDay,
};
