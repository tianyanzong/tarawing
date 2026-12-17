'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// A card a day, and a note on what came of a reading.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { TAROT_TOPICS } = serverRequire('./data/tarotTopics');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

const TODAY = new Date().toISOString().slice(0, 10);
const daysFromToday = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

dbTest('reasons to come back', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());

  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const PASSWORD = 'quiet-harbour-42';
  let caller = 0;
  async function newUser(email) {
    caller += 1;
    const data = await expect(201, 'POST', '/api/auth/register', {
      body: { name: 'Priya', email, password: PASSWORD }, headers: { 'X-Forwarded-For': `203.0.113.${caller}` },
    });
    return data.token;
  }

  await t.test('one card a day, the same all day, worded for the chosen topic', async () => {
    const token = await newUser('daily@example.test');
    assert.equal(await expect(200, 'GET', `/api/daily-card?date=${TODAY}`, { token }), null);
    const first = await expect(200, 'POST', '/api/daily-card', { token, body: { date: TODAY, topic: 'career' } });
    assert.equal(first.date, TODAY);
    assert.equal(first.message, TAROT_TOPICS[first.card.name].career[first.card.reversed ? 1 : 0]);
    const again = await expect(200, 'POST', '/api/daily-card', { token, body: { date: TODAY, topic: 'money' } });
    assert.deepEqual(again, first);
    assert.deepEqual(await expect(200, 'GET', `/api/daily-card?date=${TODAY}`, { token }), first);
    const list = await expect(200, 'GET', '/api/readings', { token });
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0].id, first.id);
    assert.equal(list.items[0].type, 'tarot');
  });

  await t.test('cards asked for at once are still one card', async () => {
    const token = await newUser('race@example.test');
    const cards = await Promise.all([1, 2, 3, 4].map(() => expect(200, 'POST', '/api/daily-card', { token, body: { date: TODAY } })));
    assert.equal(new Set(cards.map((card) => card.id)).size, 1);
  });

  await t.test('only a day next to today can be drawn, and only when signed in', async () => {
    const token = await newUser('dates@example.test');
    await expect(400, 'POST', '/api/daily-card', { token, body: { date: daysFromToday(3) } });
    await expect(400, 'POST', '/api/daily-card', { token, body: { date: 'today' } });
    await expect(401, 'POST', '/api/daily-card', { body: { date: TODAY } });
  });

  await t.test('a note on what came of it is the owner\'s alone', async () => {
    const token = await newUser('note@example.test');
    const other = await newUser('other@example.test');
    const reading = await expect(201, 'POST', '/api/readings', { token, body: { type: 'holy_triangle', question: 'Should I move?' } });
    const route = `/api/readings/${reading.id}/outcome`;

    const saved = await expect(200, 'PUT', route, { token, body: { note: '  I stayed, and it was right.  ' } });
    assert.equal(saved.outcomeNote, 'I stayed, and it was right.');
    assert.ok(saved.outcomeAt);
    assert.equal((await expect(200, 'GET', `/api/readings/${reading.id}`, { token })).outcomeNote, 'I stayed, and it was right.');

    await expect(404, 'PUT', route, { token: other, body: { note: 'Not mine' } });
    await expect(403, 'GET', `/api/readings/${reading.id}`, { token: other });
    await expect(400, 'PUT', route, { token, body: { note: 'x'.repeat(1001) } });
    await expect(422, 'PUT', route, { token, body: { note: 'I want to kill myself' } });

    const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
    const seen = await expect(200, 'GET', `/api/admin/readings/${reading.id}`, { token: root });
    assert.doesNotMatch(JSON.stringify(seen), /I stayed/);

    const { shareKey } = await expect(200, 'POST', `/api/readings/${reading.id}/share`, { token });
    assert.doesNotMatch(JSON.stringify(await expect(200, 'GET', `/api/share/${shareKey}`)), /I stayed/);

    const exported = await api.call('GET', '/api/auth/export', { token });
    assert.match(JSON.stringify(exported.body), /I stayed, and it was right\./);

    const cleared = await expect(200, 'PUT', route, { token, body: { note: '   ' } });
    assert.deepEqual(cleared, { outcomeNote: null, outcomeAt: null });
  });

  await t.test('closing an account leaves no note behind on a paid reading', async () => {
    const token = await newUser('leave@example.test');
    const reading = await expect(201, 'POST', '/api/readings', { token, body: { type: 'tarot' } });
    await expect(200, 'PUT', `/api/readings/${reading.id}/outcome`, { token, body: { note: 'Private.' } });
    await api.database.run(
      `INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,created_at,updated_at)
       SELECT 'ord_note',user_id,id,'deep_insights_card_tools',100,'refunded',created_at,created_at FROM readings WHERE id=$1`,
      [reading.id],
    );
    await expect(200, 'POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
    const left = await api.database.one('SELECT outcome_note FROM readings WHERE id=$1', [reading.id]);
    assert.equal(left?.outcome_note ?? null, null);
  });
});
