'use strict';

const findByUsername = (database, username) => database.one(
  'SELECT * FROM admins WHERE username=$1', [username],
);
const findIdByUsername = (database, username) => database.one(
  'SELECT id FROM admins WHERE username=$1', [username],
);
const listAll = (database) => database.all(
  `SELECT id,username,role,permissions,status,created_at,totp_secret IS NOT NULL AS two_factor
   FROM admins ORDER BY created_at ASC`,
);

function insertAdmin(database, { id, username, passwordHash, role, permissions, at }) {
  return database.run(
    `INSERT INTO admins (id,username,password,role,permissions,status,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'enabled',$6,$6)`,
    [id, username, passwordHash, role, JSON.stringify(permissions), at],
  );
}

const findById = (database, adminId) => database.one('SELECT * FROM admins WHERE id=$1', [adminId]);

/** Ends every earlier sign-in; returns the row so a new token can be signed. */
const updatePassword = (database, adminId, passwordHash, at) => database.one(
  `UPDATE admins SET password=$1, token_version=token_version+1, updated_at=$2 WHERE id=$3
   RETURNING *`,
  [passwordHash, at, adminId],
);

const endSessions = (database, adminId, at) => database.run(
  'UPDATE admins SET token_version=token_version+1, updated_at=$1 WHERE id=$2', [at, adminId],
);

const deleteById = (database, adminId) => database.run('DELETE FROM admins WHERE id=$1', [adminId]);

const savePendingSecret = (database, adminId, secret) => database.run(
  'UPDATE admins SET totp_pending=$1 WHERE id=$2', [secret, adminId],
);

/** Makes the pending secret the live one and ends earlier sign-ins; null if it changed meanwhile. */
const activateSecret = (database, adminId, { pending, step, recovery, at }) => database.one(
  `UPDATE admins SET totp_secret=totp_pending, totp_pending=NULL, totp_last_step=$1, totp_recovery=$2,
     token_version=token_version+1, updated_at=$3
   WHERE id=$4 AND totp_pending=$5 RETURNING *`,
  [step, JSON.stringify(recovery), at, adminId, pending],
);

/** Null when this step, or a later one, has been used already. */
const useStep = (database, adminId, step) => database.one(
  `UPDATE admins SET totp_last_step=$1
   WHERE id=$2 AND (totp_last_step IS NULL OR totp_last_step < $1) RETURNING id`,
  [step, adminId],
);

/** Null when the list is no longer `before`, so one code cannot be spent twice. */
const replaceRecovery = (database, adminId, before, after) => database.one(
  'UPDATE admins SET totp_recovery=$1 WHERE id=$2 AND totp_recovery=$3 RETURNING id',
  [JSON.stringify(after), adminId, before],
);

const clearTwoFactor = (database, adminId, at) => database.one(
  `UPDATE admins SET totp_secret=NULL, totp_pending=NULL, totp_last_step=NULL, totp_recovery='[]',
     token_version=token_version+1, updated_at=$1 WHERE id=$2 RETURNING id, username`,
  [at, adminId],
);

module.exports = {
  activateSecret, clearTwoFactor, deleteById, endSessions, findById, findByUsername, findIdByUsername,
  insertAdmin, listAll, replaceRecovery, savePendingSecret, updatePassword, useStep,
};
