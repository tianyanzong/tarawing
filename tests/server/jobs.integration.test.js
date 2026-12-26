'use strict';
// Work kept in the database: it is retried, done once, and outlives the process.
const { serverRequire, useServiceDatabase } = require('./support/serviceDatabase');
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { eventually } = require('./support/fakeSmtp');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;

dbTest('queued work', { timeout: 120000 }, async (t) => {
  const { db, id, now, addUser } = await useServiceDatabase(t, connectionString);
  const { enqueue } = serverRequire('./services/jobQueue');
  const { FinalJobError, createRunner } = serverRequire('./services/jobRunner');
  const row = (jobId) => db.one('SELECT * FROM jobs WHERE id=$1', [jobId]);
  const runners = [];
  function runner(kind, handler, options = {}) {
    const made = createRunner({
      lanes: [{ kinds: [kind], width: 2 }], handlers: { [kind]: { delaysMs: [60000, 60000], ...handler } },
      database: db, pollMs: 40, ...options,
    });
    runners.push(made);
    made.start();
    return made;
  }
  t.afterEach(async () => { for (const made of runners.splice(0)) await made.stop(); });

  await t.test('finished work leaves nothing behind when it need not be read again', async () => {
    const seen = [];
    const job = await enqueue(db, { kind: 'a', payload: { n: 1 } });
    runner('a', { run: async (payload) => { seen.push(payload.n); } });
    await eventually(async () => !(await row(job.id)), 'the job was removed');
    assert.deepEqual(seen, [1]);
  });

  await t.test('a failure is tried again later, then given up without keeping its contents', async () => {
    let tries = 0;
    const lost = [];
    const job = await enqueue(db, { kind: 'b', payload: { secret: 'words' }, maxAttempts: 2 });
    runner('b', { run: async () => { tries += 1; throw new Error('no luck'); }, giveUp: async (gone, err) => lost.push([gone.payload.secret, err.message]) });
    const waiting = await eventually(async () => { const r = await row(job.id); return r.status === 'queued' && r.attempts === 1 && r; }, 'the first failure');
    assert.ok(Date.parse(waiting.run_at) > Date.now() + 30000, 'it waits before the next try');
    assert.equal(waiting.last_error, 'no luck');
    await db.run('UPDATE jobs SET run_at=$1 WHERE id=$2', [now(), job.id]);
    const failed = await eventually(async () => { const r = await row(job.id); return r.status === 'failed' && r; }, 'giving up');
    assert.deepEqual(failed.payload, {});
    assert.equal(tries, 2);
    assert.deepEqual(lost, [['words', 'no luck']]);
  });

  await t.test('a failure that no retry can mend is not retried', async () => {
    const job = await enqueue(db, { kind: 'c', payload: {}, maxAttempts: 5 });
    runner('c', { run: async () => { throw new FinalJobError('never'); } });
    const failed = await eventually(async () => { const r = await row(job.id); return r.status === 'failed' && r; }, 'giving up');
    assert.equal(failed.attempts, 1);
  });

  await t.test('work cut off by a crash is picked up by the next process', async () => {
    const job = await enqueue(db, { kind: 'd', payload: {}, maxAttempts: 3 });
    // What a killed process leaves: running, with a lease nobody renews.
    await db.run("UPDATE jobs SET status='running', attempts=1, locked_until=$1 WHERE id=$2", [new Date(Date.now() + 400).toISOString(), job.id]);
    let done = 0;
    runner('d', { run: async () => { done += 1; } });
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(done, 0, 'not while the lease holds');
    await eventually(async () => !(await row(job.id)), 'the job was finished');
    assert.equal(done, 1);
  });

  await t.test('work that keeps crashing the process is given up', async () => {
    const job = await enqueue(db, { kind: 'e', payload: {}, maxAttempts: 2 });
    await db.run("UPDATE jobs SET status='running', attempts=2, locked_until=$1 WHERE id=$2", [now(), job.id]);
    let done = 0;
    runner('e', { run: async () => { done += 1; } });
    await eventually(async () => (await row(job.id)).status === 'failed', 'giving up');
    assert.equal(done, 0);
  });

  await t.test('two processes never do the same work, however long it takes', async () => {
    let done = 0;
    // Longer than the lease, which is long enough for a busy machine to renew in time.
    const run = async () => { done += 1; await new Promise((resolve) => setTimeout(resolve, 5000)); };
    const job = await enqueue(db, { kind: 'f', payload: {} });
    runner('f', { run }, { leaseMs: 2000 });
    runner('f', { run }, { leaseMs: 2000 });
    await eventually(async () => !(await row(job.id)), 'the job was finished');
    assert.equal(done, 1);
  });

  await t.test('one job stands for work already waiting, and goes with its owner', async () => {
    const userId = await addUser();
    const first = await enqueue(db, { kind: 'g', payload: {}, dedupeKey: 'g:1', userId });
    const second = await enqueue(db, { kind: 'g', payload: {}, dedupeKey: 'g:1', userId });
    assert.equal(second.id, first.id);
    await db.run('DELETE FROM users WHERE id=$1', [userId]);
    assert.equal(await row(first.id), null);
  });

  await t.test('work rolled back with its transaction is never done', async () => {
    await assert.rejects(db.tx(async (tx) => {
      await enqueue(tx, { kind: 'h', payload: {} });
      throw new Error('rolled back');
    }));
    assert.equal((await db.one("SELECT COUNT(*)::int AS c FROM jobs WHERE kind='h'")).c, 0);
  });

  await t.test('a Deep Insights draft survives a restart, and a hand-written one is kept', async (sub) => {
    const aiReading = serverRequire('./services/aiReading');
    let writing = false;
    let answer = () => { writing = true; return new Promise(() => {}); };
    sub.mock.method(aiReading, 'generateAiReading', () => answer());
    const deep = serverRequire('./services/deepInsightsService');
    const { handlers } = serverRequire('./services/jobHandlers');
    const userId = await addUser('Paid');
    const readingId = id('rd');
    await db.run(
      `INSERT INTO readings (id,user_id,type,question,status,input_data,result_basic,created_at,updated_at)
       VALUES ($1,$2,'tarot','Q','new','{}','{"cards":[]}',$3,$3)`, [readingId, userId, now()],
    );
    const reading = await db.one('SELECT * FROM readings WHERE id=$1', [readingId]);
    const start = () => {
      const made = createRunner({ lanes: [{ kinds: ['deep_insights'], width: 1 }], handlers, database: db, pollMs: 40, leaseMs: 300 });
      // Killed, not waited for: after a failure here, its work may never end.
      sub.after(() => made.kill());
      made.start();
      return made;
    };
    await db.tx((tx) => deep.queueAfterPayment(tx, reading, userId));
    const killed = start();
    // Not only claimed: a killed runner still on its way to the AI would take an answer meant for the next one.
    await eventually(() => writing, 'the writing was started');
    assert.equal((await db.one("SELECT status FROM jobs WHERE kind='deep_insights'")).status, 'running');
    killed.kill();
    answer = async () => ({ ok: true, text: 'Written after the restart', providerName: 'Stub' });
    start();
    const draft = () => db.one('SELECT deep_insights_draft AS text, deep_insights_report AS report FROM readings WHERE id=$1', [readingId]);
    await eventually(async () => (await draft()).text, 'the draft was written');
    assert.deepEqual(await draft(), { text: 'Written after the restart', report: null });

    // An admin asks for a new one, then types their own before it is ready.
    let release;
    answer = () => new Promise((resolve) => { release = () => resolve({ ok: true, text: 'From the machine', providerName: 'Stub' }); });
    await db.run("INSERT INTO orders (id,user_id,reading_id,product_code,amount_cents,status,created_at,updated_at) VALUES ('ord_p',$1,$2,'deep_insights_tarot',1,'paid',$3,$3)", [userId, readingId, now()]);
    const asked = await deep.generateForAdmin(readingId);
    await eventually(() => release, 'the writing started');
    await deep.saveDraft(readingId, 'By hand');
    release();
    const status = await eventually(async () => { const s = await deep.generationStatus(readingId, asked.id); return s.status === 'failed' && s; }, 'the job ended');
    assert.match(status.error, /changed/i);
    assert.equal((await draft()).text, 'By hand');
  });
});
