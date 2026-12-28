'use strict';
// The seed of a draw: kept with the reading and shown to whoever may see the reading, nobody else.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('the proof of a draw', { timeout: 180000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const register = async (name) => (await expect(201, 'POST', '/api/auth/register', {
    body: { name, email: `${name}@example.test`, password: 'quiet-harbour-42' },
  })).token;
  const ann = await register('ann');
  const bob = await register('bob');
  const draw = (body, token) => expect(201, 'POST', '/api/readings', { token, body });
  const has = (value, text) => JSON.stringify(value).includes(text);

  await t.test('a draw answers with structured cards and a proof that fits its hash', async () => {
    for (const type of ['tarot', 'playing_cards', 'gypsy_cross', 'hexagram']) {
      const { resultBasic, drawProof } = await draw({ type });
      resultBasic.cards.forEach((entry, index) => {
        assert.equal(entry.positionIndex, index);
        assert.equal(typeof entry.isReversed, 'boolean');
        assert.ok(entry.cardId && entry.positionMeaning && entry.card.name, type);
      });
      assert.match(drawProof.seed, /^[0-9a-f]{64}$/);
      assert.equal(drawProof.seedHash, createHash('sha256').update(Buffer.from(drawProof.seed, 'hex')).digest('hex'));
    }
  });

  await t.test('a chart has no proof', async () => {
    const chart = await draw({ type: 'astrology_natal', birthDate: '1992-04-18' });
    assert.equal(chart.drawProof, null);
    assert.equal((await expect(200, 'GET', `/api/readings/${chart.id}`)).drawProof, null);
  });

  await t.test('the same request number gives the same proof', async () => {
    const body = { type: 'tarot', requestId: randomUUID() };
    const { drawProof } = await draw(body);
    assert.ok(drawProof);
    assert.deepEqual((await draw(body)).drawProof, drawProof);
  });

  await t.test('only the owner sees it: not another account, a share link or an admin', async () => {
    const { id, drawProof } = await draw({ type: 'holy_triangle' }, ann);
    const { seed, seedHash } = drawProof;
    assert.deepEqual((await expect(200, 'GET', `/api/readings/${id}`, { token: ann })).drawProof, drawProof);
    assert.ok(!has(await expect(403, 'GET', `/api/readings/${id}`, { token: bob }), seed));

    const { shareKey } = await expect(200, 'POST', `/api/readings/${id}/share`, { token: ann });
    const shared = await expect(200, 'GET', `/api/share/${shareKey}`);
    assert.ok(shared.resultBasic.cards.length === 3 && !has(shared, seed) && !has(shared, seedHash));

    const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
    const staff = await expect(200, 'GET', `/api/admin/readings/${id}`, { token: root });
    assert.ok(staff.resultBasic && !has(staff, seed) && !has(staff, seedHash));
  });

  await t.test('a daily card keeps its proof, and the export carries it', async () => {
    const daily = await expect(200, 'POST', '/api/daily-card', {
      token: ann, body: { date: new Date().toISOString().slice(0, 10) },
    });
    const view = await expect(200, 'GET', `/api/readings/${daily.id}`, { token: ann });
    assert.ok(view.resultBasic.cards[0].cardId);
    const exported = await expect(200, 'GET', '/api/auth/export', { token: ann });
    assert.ok(view.drawProof && has(exported, view.drawProof.seed));
  });

  await t.test('a reading from before this has none and still opens', async () => {
    const { id } = await draw({ type: 'tarot' }, ann);
    await database.run('UPDATE readings SET draw_proof=NULL WHERE id=$1', [id]);
    assert.equal((await expect(200, 'GET', `/api/readings/${id}`, { token: ann })).drawProof, null);
  });
});
