'use strict';

const findByUsername = (database, username) => database.one(
  'SELECT * FROM admins WHERE username=$1', [username],
);
const findIdByUsername = (database, username) => database.one(
  'SELECT id FROM admins WHERE username=$1', [username],
);
const listAll = (database) => database.all(
  'SELECT id,username,role,permissions,status,created_at FROM admins ORDER BY created_at ASC',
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

const deleteById = (database, adminId) => database.run('DELETE FROM admins WHERE id=$1', [adminId]);

module.exports = {
  deleteById, findById, findByUsername, findIdByUsername, insertAdmin, listAll, updatePassword,
};
