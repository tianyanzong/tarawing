'use strict';

/** The id is the hash of the image, so saving one that is there changes nothing. */
const insertImage = (database, { id, mime, data, at }) => database.run(
  'INSERT INTO payment_images (id,mime,data,created_at) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING',
  [id, mime, data, at],
);

const findImage = (database, id) => database.one('SELECT mime,data FROM payment_images WHERE id=$1', [id]);

const countImages = async (database, ids) => (
  await database.one('SELECT COUNT(*)::int AS c FROM payment_images WHERE id=ANY($1)', [ids])
).c;

module.exports = { countImages, findImage, insertImage };
