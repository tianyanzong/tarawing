'use strict';
// A customer finds their own readings by question, note, type and day.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('readings are found by question, type and day', { timeout: 120000 }, async (t) => {
  const { db, addUser } = await useServiceDatabase(t, connectionString);
  const { signUserToken } = serverRequire('./middlewares/auth');
  const server = serverRequire('./app').createApp().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => { server.once('listening', resolve); });
  const mine = await addUser('Mine');
  const other = await addUser('Other');
  for (const [id, userId, type, question, at] of [
    ['a', mine, 'tarot', 'Should I move to Lisbon?', '2026-12-01T08:00:00.000Z'],
    ['b', mine, 'astrology_natal', 'What does 100% effort mean?', '2026-12-02T08:00:00.000Z'],
    ['c', mine, 'tarot', null, '2026-12-03T08:00:00.000Z'],
    ['d', mine, 'tarot', '我该换工作吗', '2026-12-04T08:00:00.000Z'],
    ['x', other, 'tarot', 'Should they move to Lisbon?', '2026-12-01T08:00:00.000Z'],
  ]) {
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,created_at,updated_at)
       VALUES ($1,$2,$3,$4,'new','{}','{"cards":[]}',$5,$5)`, [id, userId, type, question, at],
    );
  }
  async function ask(query, status = 200) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/readings?${new URLSearchParams(query)}`, {
      headers: { cookie: `tarawing_user=${signUserToken({ id: mine })}` },
    });
    assert.equal(response.status, status, JSON.stringify(query));
    return (await response.json()).data;
  }
  const found = async (query) => (await ask(query)).items.map((row) => row.id).join('');

  assert.equal(await found({}), 'dcba');
  assert.equal(await found({ q: ' lisbon ' }), 'a', 'any case, and only their own');
  assert.equal(await found({ q: '换工作' }), 'd');
  assert.equal(await found({ q: '100%' }), 'b');
  assert.equal(await found({ q: '%' }), 'b', 'a percent sign is a percent sign');
  assert.equal(await found({ type: 'tarot' }), 'dca');
  // The end is the first moment that no longer counts; an offset is understood.
  assert.equal(await found({ from: '2026-12-02T00:00:00.000Z', to: '2026-12-04T08:00:00.000Z' }), 'cb');
  assert.equal(await found({ from: '2026-12-04T10:00:00+02:00' }), 'd');
  assert.equal(await found({ q: 'lisbon', type: 'astrology_natal' }), '');

  const first = await ask({ type: 'tarot', limit: '2' });
  assert.deepEqual(first.items.map((row) => row.id), ['d', 'c']);
  assert.equal(await found({ type: 'tarot', limit: '2', cursor: first.nextCursor }), 'a', 'the next page keeps the search');

  // What they wrote about it later is searched too, and the list says that is why it is there.
  await db.run("UPDATE readings SET outcome_note='We went to Porto, 50% cheaper' WHERE id IN ('b','x')");
  await db.run("UPDATE readings SET outcome_note='Lisbon it was', admin_notes='staffword' WHERE id='a'");
  const reasons = async (q) => (await ask({ q })).items.map((row) => [row.id, row.foundInNote]);
  assert.deepEqual(await reasons('porto'), [['b', true]], 'only their own note');
  assert.deepEqual(await reasons('50%'), [['b', true]]);
  assert.deepEqual(await reasons('100%'), [['b', false]]);
  assert.deepEqual(await reasons('lisbon'), [['a', false]], 'the question shows why already');
  assert.deepEqual(await reasons('staffword'), [], 'what staff wrote is never searched');
  assert.equal(await found({ q: 'porto', type: 'tarot' }), '');
  assert.equal((await ask({})).items[0].foundInNote, false);

  await ask({ type: 'nonsense' }, 400);
  await ask({ from: 'yesterday' }, 400);
  await ask({ q: 'x'.repeat(201) }, 400);
});
