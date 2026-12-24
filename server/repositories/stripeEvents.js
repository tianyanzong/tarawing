'use strict';
// Stripe events already received, so a repeat is not done twice.

const record = (database, { id, type, at }) => database.run(
  'INSERT INTO stripe_events (id,type,received_at) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING', [id, type, at],
);
const find = (database, id) => database.one('SELECT id, processed_at FROM stripe_events WHERE id=$1', [id]);
const markProcessed = (database, id, at) => database.run('UPDATE stripe_events SET processed_at=$1 WHERE id=$2', [at, id]);

const deleteBefore = (database, beforeIso) => database.run('DELETE FROM stripe_events WHERE received_at<$1', [beforeIso]);

module.exports = { deleteBefore, find, markProcessed, record };
