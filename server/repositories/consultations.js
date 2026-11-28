'use strict';

function insertConsultation(database, { id, userId, name, contact, question, at }) {
  return database.run(
    `INSERT INTO consultations (id,user_id,name,contact,question,status,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'open',$6,$6)`,
    [id, userId, name, contact, question, at],
  );
}

const listForUser = (database, userId) => database.all(
  'SELECT * FROM consultations WHERE user_id=$1 ORDER BY created_at DESC', [userId],
);
const listRecent = (database) => database.all('SELECT * FROM consultations ORDER BY created_at DESC LIMIT 200');
const saveReply = (database, consultationId, reply, at) => database.run(
  "UPDATE consultations SET admin_reply=$1, status='answered', updated_at=$2 WHERE id=$3",
  [reply, at, consultationId],
);

module.exports = { insertConsultation, listForUser, listRecent, saveReply };
