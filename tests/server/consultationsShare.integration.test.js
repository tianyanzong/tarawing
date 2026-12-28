'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Consultations (off until a super admin opens them) and what a share link shows.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const apiTest = connectionString ? test : test.skip;

async function setup(t) {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const expect = async (status, method, route, options) => {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route} -> ${response.status} ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  };
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const register = async (name) => (await expect(201, 'POST', '/api/auth/register', {
    body: { name, email: `${name}@example.test`, password: 'long-enough-password' },
  })).token;
  return { api, expect, root, register };
}

apiTest('consultations stay closed until a super admin opens them', { timeout: 300000 }, async (t) => {
  const { api, expect, root, register } = await setup(t);
  const alice = await register('alice');
  const bob = await register('bob');
  const ask = (status, question, token = alice) => expect(status, 'POST', '/api/consultations', { token, body: { question } });

  assert.equal((await expect(200, 'GET', '/api/settings')).consultationsEnabled, false);
  await ask(404, 'Are you there?');

  const manager = await expect(201, 'POST', '/api/admin/admins', {
    token: root,
    body: {
      username: 'settings-only', password: 'scoped-password', role: 'admin', permissions: ['settings', 'consults'],
      currentPassword: SUPER_ADMIN.password,
    },
  });
  const scoped = (await expect(200, 'POST', '/api/admin/login', {
    body: { username: manager.username, password: 'scoped-password' },
  })).token;
  await expect(403, 'PUT', '/api/admin/features', { token: scoped, body: { consultationsEnabled: true } });
  await expect(400, 'PUT', '/api/admin/settings', { token: scoped, body: { consultationsEnabled: true } });
  await ask(404, 'Still closed?');

  await expect(400, 'PUT', '/api/admin/features', { token: root, body: { consultationsEnabled: 'yes' } });
  await expect(200, 'PUT', '/api/admin/features', { token: root, body: { consultationsEnabled: true } });
  assert.equal((await expect(200, 'GET', '/api/settings')).consultationsEnabled, true);
  assert.equal((await expect(200, 'GET', '/api/admin/features', { token: scoped })).consultationsEnabled, true);

  // Questions are free here: payment is covered in consultation.paid.integration.test.js.
  await api.database.run(
    `INSERT INTO settings (key,value,updated_at) VALUES ('membership',$1,$2)`,
    [JSON.stringify({ consultationCents: 0 }), new Date().toISOString()],
  );
  await ask(401, 'Anonymous?', null);
  await ask(400, '   ');
  const refused = await ask(422, 'I want to kill myself');
  assert.equal(refused.details.code, 'SUPPORT');
  const asked = await ask(201, 'What should I know about my work?');
  assert.equal((await expect(200, 'GET', '/api/consultations', { token: alice })).length, 1);
  assert.equal((await expect(200, 'GET', '/api/consultations', { token: bob })).length, 0);
  const [listed] = await expect(200, 'GET', '/api/admin/consultations', { token: scoped });
  assert.equal(listed.userEmail, 'alice@example.test');

  const replyRoute = `/api/admin/consultations/${asked.id}/reply`;
  for (const body of [{}, { reply: '  ' }, { reply: { text: 'x' } }, { reply: 'x'.repeat(4001) }]) {
    await expect(400, 'POST', replyRoute, { token: scoped, body });
  }
  await expect(404, 'POST', '/api/admin/consultations/missing/reply', { token: scoped, body: { reply: 'Hello' } });
  const notices = async () => (await expect(200, 'GET', '/api/notifications', { token: alice }))
    .filter((notice) => notice.type === 'consultation.answered');
  await expect(200, 'POST', replyRoute, { token: scoped, body: { reply: 'Take the meeting.' } });
  await expect(200, 'POST', replyRoute, { token: scoped, body: { reply: 'Take the meeting.' } });
  assert.equal((await notices()).length, 1);

  // Closing again keeps what was already asked.
  await expect(200, 'PUT', '/api/admin/features', { token: root, body: { consultationsEnabled: false } });
  await ask(404, 'Too late?');
  const [kept] = await expect(200, 'GET', '/api/consultations', { token: alice });
  assert.equal(kept.adminReply, 'Take the meeting.');
  assert.equal(kept.status, 'answered');

  const actions = await api.database.all('SELECT action FROM audit_logs');
  for (const action of ['consultations.toggle', 'consultations.reply']) {
    assert.ok(actions.some((row) => row.action === action), `${action} was not logged`);
  }
});

apiTest('a share link shows the draw, never the question, and can be stopped', { timeout: 300000 }, async (t) => {
  const { expect, register } = await setup(t);
  const alice = await register('alice');
  const bob = await register('bob');
  const question = 'Should I leave Zanzibar Holdings?';
  const birth = { birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.87, longitude: 151.21 };

  for (const body of [
    { type: 'holy_triangle', question },
    { type: 'astrology_natal', question, ...birth },
    { type: 'astrology_yearly', question, ...birth },
    // Its caveats, which the simple report repeats, name the zone of the birthplace.
    { type: 'astrology_natal', question, ...birth, latitude: 43.825, longitude: 87.6 },
    { type: 'astrology_synastry', question, ...birth, partner: { ...birth, birthDate: '1990-11-02' } },
  ]) {
    const reading = await expect(201, 'POST', '/api/readings', { token: alice, body });
    // The owner's own simple report quotes the question, and is saved.
    await expect(200, 'POST', `/api/readings/${reading.id}/simple-report`, { token: alice });
    const { shareKey } = await expect(200, 'POST', `/api/readings/${reading.id}/share`, { token: alice });
    assert.equal((await expect(200, 'GET', `/api/readings/${reading.id}`, { token: alice })).shareKey, shareKey);

    const shared = await expect(200, 'GET', `/api/share/${shareKey}`);
    assert.deepEqual(Object.keys(shared).sort(), ['createdAt', 'resultBasic', 'simpleReport', 'simpleReportDoc', 'type'], body.type);
    assert.ok(shared.simpleReport.length > 40, body.type);
    assert.doesNotMatch(JSON.stringify(shared), /Zanzibar|1992-04|1990-11|utcDate|Australia|Asia\//, body.type);

    // The picture beside the link: the layout and its cards, nothing else.
    const picture = await expect(200, 'GET', `/api/share/${shareKey}/picture`);
    assert.deepEqual(Object.keys(picture).sort(), ['cards', 'type'], body.type);
    assert.equal(picture.cards.length, body.type === 'holy_triangle' ? 3 : 0, body.type);
    for (const card of picture.cards) {
      assert.deepEqual(Object.keys(card).sort(), ['image', 'name', 'position', 'reversed']);
      assert.match(card.image, /^data:image\/jpeg;base64,\/9j\//);
    }

    await expect(401, 'DELETE', `/api/readings/${reading.id}/share`);
    await expect(404, 'DELETE', `/api/readings/${reading.id}/share`, { token: bob });
    await expect(200, 'DELETE', `/api/readings/${reading.id}/share`, { token: alice });
    await expect(404, 'GET', `/api/share/${shareKey}`);
    await expect(404, 'GET', `/api/share/${shareKey}/picture`);
    assert.equal((await expect(200, 'GET', `/api/readings/${reading.id}`, { token: alice })).shareKey, null);
  }
});
