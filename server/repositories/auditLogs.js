'use strict';

function insertAdminAction(database, { id, admin, action, target, meta, at }) {
  return database.run(
    `INSERT INTO audit_logs (id,admin_id,admin_name,action,target,meta,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [id, admin?.id || null, admin?.username || null, action, target, JSON.stringify(meta), at],
  );
}

const listRecent = (database) => database.all('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200');

/** Filtered monitor view. Only fixed column names are placed in the SQL text. */
function search(database, { from, to, eventType, limit }) {
  const where = [];
  const params = [];
  if (from) {
    params.push(from);
    where.push(`created_at >= $${params.length}`);
  }
  if (to) {
    params.push(to);
    where.push(`created_at < $${params.length}`);
  }
  if (eventType) {
    params.push(eventType);
    where.push(`action = $${params.length}`);
  }
  params.push(limit);
  return database.all(
    `SELECT id,admin_id,admin_name,action,target,meta,created_at
     FROM audit_logs
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY created_at DESC
     LIMIT $${params.length}`,
    params,
  );
}

const listEventTypes = (database) => database.all('SELECT DISTINCT action FROM audit_logs ORDER BY action ASC');

module.exports = { insertAdminAction, listEventTypes, listRecent, search };
