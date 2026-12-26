'use strict';

const PROFILE_COLUMNS = 'id,name,email,role,email_verified_at,created_at';

const findById = (database, userId) => database.one('SELECT * FROM users WHERE id=$1', [userId]);
const findByEmail = (database, email) => database.one('SELECT * FROM users WHERE email=$1', [email]);
const findIdByEmail = (database, email) => database.one('SELECT id FROM users WHERE email=$1', [email]);
const listEmails = (database, userIds) => database.all('SELECT id,email FROM users WHERE id=ANY($1) ORDER BY email', [userIds]);
const findOtherIdByEmail = (database, email, userId) => database.one(
  'SELECT id FROM users WHERE email=$1 AND id<>$2', [email, userId],
);
const findProfileById = (database, userId) => database.one(
  `SELECT ${PROFILE_COLUMNS} FROM users WHERE id=$1`, [userId],
);
const findProfileByEmail = (database, email) => database.one(
  `SELECT ${PROFILE_COLUMNS} FROM users WHERE email=$1`, [email],
);
const findContactById = (database, userId) => database.one(
  'SELECT id,name,email FROM users WHERE id=$1', [userId],
);

function insertUser(database, { id, name, email, passwordHash, at }) {
  return database.run(
    'INSERT INTO users (id,name,email,password,role,created_at,updated_at) VALUES ($1,$2,$3,$4,\'normal\',$5,$5)',
    [id, name, email, passwordHash, at],
  );
}

const touchLastActive = (database, userId, at) => database.run(
  'UPDATE users SET last_active=$1 WHERE id=$2', [at, userId],
);

/** A null name or email keeps the current value; a new email becomes unverified. */
function updateProfile(database, userId, { name, email, at }) {
  return database.run(
    `UPDATE users
     SET name=COALESCE($1,name), email=COALESCE($2,email),
         email_verified_at=CASE WHEN $2 IS NULL THEN email_verified_at ELSE NULL END,
         updated_at=$3
     WHERE id=$4`,
    [name, email, at, userId],
  );
}

/** Ends every earlier sign-in; returns the row so a new token can be signed. */
const updatePassword = (database, userId, passwordHash, at) => database.one(
  `UPDATE users SET password=$1, token_version=token_version+1, updated_at=$2 WHERE id=$3
   RETURNING *`,
  [passwordHash, at, userId],
);

const endSessions = (database, userId, at) => database.run(
  'UPDATE users SET token_version=token_version+1, updated_at=$1 WHERE id=$2', [at, userId],
);

/** A reset link proves mailbox ownership, so it also verifies the email. */
function resetPassword(database, userId, passwordHash, at) {
  return database.run(
    `UPDATE users
     SET password=$1, token_version=token_version+1,
         email_verified_at=COALESCE(email_verified_at,$2), updated_at=$2
     WHERE id=$3`,
    [passwordHash, at, userId],
  );
}

const markEmailVerified = (database, userId, at) => database.run(
  'UPDATE users SET email_verified_at=COALESCE(email_verified_at,$1), updated_at=$1 WHERE id=$2',
  [at, userId],
);
const setRole = (database, userId, role, at) => database.run(
  'UPDATE users SET role=$1, updated_at=$2 WHERE id=$3', [role, at, userId],
);
const deleteById = (database, userId) => database.run('DELETE FROM users WHERE id=$1', [userId]);
/** All of them, and those opened since each of three times. */
const countOverPeriods = (database, [day, week, month]) => database.one(
  `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE created_at>=$1)::int AS day,
     COUNT(*) FILTER (WHERE created_at>=$2)::int AS week, COUNT(*) FILTER (WHERE created_at>=$3)::int AS month
   FROM users`, [day, week, month],
);
/** New accounts per UTC day since a time. */
const countByDaySince = (database, sinceIso) => database.all(
  'SELECT SUBSTR(created_at,1,10) AS day, COUNT(*)::int AS c FROM users WHERE created_at>=$1 GROUP BY 1', [sinceIso],
);

/** Holds the row until the transaction ends. */
const lock = (database, userId) => database.one('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
/** Null when nothing is being deleted. */
const setDeletingAt = (database, userId, at) => database.run('UPDATE users SET deleting_at=$1 WHERE id=$2', [at, userId]);

module.exports = {
  lock, setDeletingAt,
  countByDaySince, countOverPeriods, deleteById, endSessions, findByEmail, findById, findContactById, findIdByEmail,
  findOtherIdByEmail, findProfileByEmail, findProfileById, insertUser, listEmails,
  markEmailVerified, resetPassword, setRole, touchLastActive, updatePassword, updateProfile,
};
