'use strict';
// Staff find a reading by what they may see in the list, by the customer or by their notes.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('the admin list of readings can be searched', { timeout: 120000 }, async (t) => {
  const { db, addUser } = await useServiceDatabase(t, connectionString);
  const { listReadingsForAdmin } = serverRequire('./services/adminReadingService');
  const mira = await addUser('Mira');
  const add = (name, minute, { user = null, type = 'tarot', question = null, notes = null, followUp = null, outcome = null, report = null } = {}) => db.run(
    `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,admin_notes,followup_question,outcome_note,simple_report,created_at,updated_at)
     VALUES ($1,$2,$3,$4,'new','{}','{}',$5,$6,$7,$8,$9,$9)`,
    [`rd_${name}`, user, type, question, notes, followUp, outcome, report, `2026-12-27T04:0${minute}:00.000Z`],
  );
  await add('a', 1, { question: 'Will the MOVE work out?' });
  await add('b', 2, { user: mira, type: 'holy_triangle', question: 'About my job' });
  await add('c', 3, { notes: 'Asked again about the move', type: 'holy_triangle' });
  await add('d', 4, { followUp: 'And if I move later?' });
  await add('e', 5, { question: '100% sure_thing' });
  await add('f', 6, { outcome: 'The move went well', report: 'A move is near.' });
  const find = async (filters) => (await listReadingsForAdmin({ limit: 25, ...filters })).items.map((row) => row.id);

  assert.deepEqual(await find({}), ['rd_f', 'rd_e', 'rd_d', 'rd_c', 'rd_b', 'rd_a']);
  assert.deepEqual(await find({ q: 'move' }), ['rd_d', 'rd_c', 'rd_a'], 'not the reports, nor the note staff do not see');
  assert.deepEqual(await find({ q: 'move', type: 'holy_triangle' }), ['rd_c']);
  assert.deepEqual(await find({ q: 'mira' }), ['rd_b'], 'by name');
  assert.deepEqual(await find({ q: '@example.test' }), ['rd_b'], 'by email');
  assert.deepEqual(await find({ q: 'rd_e' }), ['rd_e'], 'by its number');
  assert.deepEqual(await find({ q: '0% sure_' }), ['rd_e']);
  assert.deepEqual(await find({ q: '%' }), ['rd_e'], 'a sign is a sign, not a wildcard');
  assert.deepEqual(await find({ q: "'; DROP TABLE readings; --" }), []);

  const first = await listReadingsForAdmin({ q: 'move', limit: 2 });
  assert.deepEqual(first.items.map((row) => row.id), ['rd_d', 'rd_c']);
  const cursor = JSON.parse(Buffer.from(first.nextCursor, 'base64url').toString());
  assert.deepEqual(await find({ q: 'move', limit: 2, cursor }), ['rd_a'], 'the next page is of the same search');
});
