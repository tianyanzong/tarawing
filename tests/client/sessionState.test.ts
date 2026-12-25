import assert from 'node:assert/strict';
import test from 'node:test';
import { SESSION_KEY, createSaver, loadState, saveState } from '../../client/state/persist';
import {
  EMPTY_STATE, HISTORY_LIMIT, sessionReducer, type SessionAction, type SessionState,
} from '../../client/state/reducer';

const cards = (name: string) => ({
  spread: 'tarot', label: 'Draw', deck: 'tarot',
  cards: [{ position: 'Draw', card: { name, meaning: 'm' } }],
});
const reading = (id: string, name = 'The Fool') => ({ id, type: 'tarot' as const, resultBasic: cards(name) });

const run = (state: SessionState, ...actions: SessionAction[]) => actions.reduce(sessionReducer, state);

/** A draw that was asked for and answered. */
function drawn(state: SessionState, id: string, requestId = `req-${id}`) {
  return run(
    state,
    { type: 'requested', surface: 'tarot', requestId },
    {
      type: 'received', surface: 'tarot', requestId, epoch: state.epoch,
      reading: reading(id), question: `q ${id}`, createdAt: '2026-11-29T01:00:00.000Z',
    },
  );
}

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

test('a draft edit changes only the fields it names', () => {
  const state = run(
    EMPTY_STATE,
    { type: 'draft', slice: 'tarot', patch: { question: 'Will it rain?' } },
    { type: 'draft', slice: 'self', patch: { birthDate: '1992-04-18' } },
  );
  assert.equal(state.drafts.tarot.question, 'Will it rain?');
  assert.equal(state.drafts.tarot.deck, EMPTY_STATE.drafts.tarot.deck);
  assert.equal(state.drafts.self.birthDate, '1992-04-18');
  assert.equal(state.drafts.partner.birthDate, '');
});

test('asking for a draw keeps the last result until the new one arrives', () => {
  const asked = run(drawn(EMPTY_STATE, 'rd_1'), { type: 'requested', surface: 'tarot', requestId: 'req-2' });
  assert.equal(asked.results.tarot?.id, 'rd_1');
  assert.equal(asked.pending.tarot, 'req-2');
  const failed = run(asked, { type: 'failed', surface: 'tarot', requestId: 'req-2' });
  assert.equal(failed.results.tarot?.id, 'rd_1');
  assert.equal(drawn(failed, 'rd_2').results.tarot?.id, 'rd_2');
});

test('an answer stores the result and the history entry, newest first', () => {
  const state = drawn(drawn(EMPTY_STATE, 'rd_1'), 'rd_2');
  assert.equal(state.results.tarot?.id, 'rd_2');
  assert.equal(state.pending.tarot, undefined);
  assert.deepEqual(state.history.map((entry) => entry.id), ['rd_2', 'rd_1']);
  assert.deepEqual(state.history[0], {
    id: 'rd_2', type: 'tarot', question: 'q rd_2', createdAt: '2026-11-29T01:00:00.000Z',
  });
});

test('an overtaken answer joins the history but does not replace the newer result', () => {
  const state = run(
    EMPTY_STATE,
    { type: 'requested', surface: 'tarot', requestId: 'old' },
    { type: 'requested', surface: 'tarot', requestId: 'new' },
    { type: 'received', surface: 'tarot', requestId: 'old', epoch: 0, reading: reading('rd_old'), question: '', createdAt: 'x' },
  );
  assert.equal(state.results.tarot, undefined);
  assert.equal(state.pending.tarot, 'new');
  assert.deepEqual(state.history.map((entry) => entry.id), ['rd_old']);
});

test('a failed request stops being pending, an older failure changes nothing', () => {
  const asked = run(EMPTY_STATE, { type: 'requested', surface: 'tarot', requestId: 'new' });
  assert.equal(run(asked, { type: 'failed', surface: 'tarot', requestId: 'old' }).pending.tarot, 'new');
  assert.equal(run(asked, { type: 'failed', surface: 'tarot', requestId: 'new' }).pending.tarot, undefined);
});

test('the history keeps a limited number of entries and drops their free reports', () => {
  let state = run(drawn(EMPTY_STATE, 'rd_0'), { type: 'simpleReport', id: 'rd_0', epoch: 0, text: 'free' });
  for (let i = 1; i <= HISTORY_LIMIT; i += 1) state = drawn(state, `rd_${i}`);
  assert.equal(state.history.length, HISTORY_LIMIT);
  assert.equal(state.history.some((entry) => entry.id === 'rd_0'), false);
  assert.equal(state.simpleReports.rd_0, undefined);
});

test('clearing a surface removes its result and keeps the history', () => {
  const state = run(drawn(EMPTY_STATE, 'rd_1'), { type: 'cleared', surface: 'tarot' });
  assert.equal(state.results.tarot, undefined);
  assert.equal(state.history.length, 1);
});

test('forgetting a reading removes every trace of it', () => {
  const state = run(
    drawn(drawn(EMPTY_STATE, 'rd_1'), 'rd_2'),
    { type: 'simpleReport', id: 'rd_2', epoch: 0, text: 'free' },
    { type: 'forgot', id: 'rd_2' },
  );
  assert.equal(state.results.tarot, undefined);
  assert.deepEqual(state.history.map((entry) => entry.id), ['rd_1']);
  assert.deepEqual(state.simpleReports, {});
});

test('anonymous work is kept when someone signs in', () => {
  const state = run(drawn(EMPTY_STATE, 'rd_1'), { type: 'owner', userId: 'usr_a' });
  assert.equal(state.owner, 'usr_a');
  assert.equal(state.results.tarot?.id, 'rd_1');
  assert.equal(state.epoch, 0);
});

for (const [name, userId] of [['signing out', null], ['a different account', 'usr_b']] as const) {
  test(`${name} discards everything, including a draw still on its way`, () => {
    const signedIn = run(
      drawn(EMPTY_STATE, 'rd_1'),
      { type: 'owner', userId: 'usr_a' },
      { type: 'draft', slice: 'self', patch: { birthDate: '1992-04-18' } },
      { type: 'requested', surface: 'natal', requestId: 'late' },
    );
    const after = run(signedIn, { type: 'owner', userId });
    assert.deepEqual(after, { ...EMPTY_STATE, owner: userId, epoch: signedIn.epoch + 1 });

    const late = run(after, {
      type: 'received', surface: 'tarot', requestId: 'late', epoch: signedIn.epoch,
      reading: reading('rd_late'), question: 'private', createdAt: 'x',
    });
    assert.equal(late, after);
  });
}

test('the same identity again changes nothing', () => {
  const state = drawn(EMPTY_STATE, 'rd_1');
  assert.equal(run(state, { type: 'owner', userId: null }), state);
});

test('saved state comes back, without what was still pending', () => {
  const storage = new MemoryStorage();
  const state = run(
    drawn(EMPTY_STATE, 'rd_1'),
    { type: 'draft', slice: 'transit', patch: { date: '2024-06-21' } },
    { type: 'simpleReport', id: 'rd_1', epoch: 0, text: 'free' },
    { type: 'requested', surface: 'natal', requestId: 'req' },
  );
  saveState(storage, state);
  assert.deepEqual(loadState(storage), { ...state, pending: {} });
});

test('nothing saved, unreadable text and an unknown version all give the empty state', () => {
  const storage = new MemoryStorage();
  assert.deepEqual(loadState(storage), EMPTY_STATE);
  for (const text of ['not json', 'null', '[]', JSON.stringify({ version: 99, state: {} })]) {
    storage.setItem(SESSION_KEY, text);
    assert.deepEqual(loadState(storage), EMPTY_STATE, text);
  }
});

test('fields of the wrong shape are replaced and bad entries dropped', () => {
  const storage = new MemoryStorage();
  storage.setItem(SESSION_KEY, JSON.stringify({
    version: 1,
    state: {
      owner: 7,
      drafts: { tarot: { deck: 5, question: 'kept' }, self: 'nope', transit: { date: 12 } },
      results: {
        tarot: { id: 'rd_bad', type: 'tarot', resultBasic: { cards: 'none' } },
        spreads: { id: 'rd_ok', type: 'holy_triangle', resultBasic: cards('The Sun') },
        synastry: { id: 'rd_wrong', type: 'astrology_synastry', resultBasic: { kind: 'transit' } },
        unknown: { id: 'x', type: 'tarot', resultBasic: {} },
      },
      history: [{ id: 'rd_ok', type: 'tarot', question: '', createdAt: 'x' }, { id: 3 }, null],
      simpleReports: { rd_ok: 'text', rd_no: 4 },
    },
  }));
  const state = loadState(storage);
  assert.equal(state.owner, null);
  assert.deepEqual(state.drafts.tarot, { deck: EMPTY_STATE.drafts.tarot.deck, question: 'kept' });
  assert.deepEqual(state.drafts.self, EMPTY_STATE.drafts.self);
  assert.equal(state.drafts.transit.date, null);
  assert.deepEqual(Object.keys(state.results), ['spreads']);
  assert.deepEqual(state.history.map((entry) => entry.id), ['rd_ok']);
  assert.deepEqual(state.simpleReports, { rd_ok: 'text' });
});

test('blocked or missing storage is ignored', () => {
  const blocked = {
    getItem(): string | null { throw new Error('blocked'); },
    setItem() { throw new Error('quota'); },
    removeItem() { throw new Error('blocked'); },
  };
  assert.deepEqual(loadState(blocked), EMPTY_STATE);
  assert.doesNotThrow(() => saveState(blocked, EMPTY_STATE));
  assert.deepEqual(loadState(null), EMPTY_STATE);
  assert.doesNotThrow(() => saveState(null, EMPTY_STATE));
});

test('a free report that arrives after the state was discarded is not kept', () => {
  const after = run(drawn(EMPTY_STATE, 'rd_1'), { type: 'owner', userId: 'usr_a' }, { type: 'owner', userId: null });
  assert.equal(run(after, { type: 'simpleReport', id: 'rd_1', epoch: 0, text: 'private' }), after);
});

test('typing is written down a few times a second, not at every key', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const storage = new MemoryStorage();
  const setItem = t.mock.method(storage, 'setItem');
  const saver = createSaver(storage);
  let state = EMPTY_STATE;
  const type = (question: string) => {
    state = run(state, { type: 'draft', slice: 'tarot', patch: { question } });
    saver.save(state);
  };
  const kept = () => loadState(storage).drafts.tarot.question;

  saver.save(state);
  assert.equal(setItem.mock.callCount(), 1, 'the first state is written at once');
  for (const text of ['W', 'Wi', 'Wil', 'Will']) type(text);
  assert.equal(setItem.mock.callCount(), 1);
  t.mock.timers.tick(300);
  assert.equal(setItem.mock.callCount(), 2);
  assert.equal(kept(), 'Will');

  type('Will it');
  saver.flush();
  assert.equal(kept(), 'Will it', 'leaving the page writes what is waiting');
  t.mock.timers.tick(1000);
  assert.equal(setItem.mock.callCount(), 3, 'and only once');
});

test('a change of person is written at once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const storage = new MemoryStorage();
  const saver = createSaver(storage);
  const mine = run(EMPTY_STATE, { type: 'owner', userId: 'usr_1' }, { type: 'draft', slice: 'tarot', patch: { question: 'private' } });
  saver.save(mine);
  saver.save(run(mine, { type: 'owner', userId: null }));
  assert.ok(!storage.getItem(SESSION_KEY)!.includes('private'));
});

test('a draw without an answer keeps its number through a reload', () => {
  const draw = { number: 'n-1', of: '{"type":"tarot"}' };
  const storage = new MemoryStorage();
  const asked = run(EMPTY_STATE, { type: 'drawOpened', surface: 'tarot', epoch: 0, draw });
  saveState(storage, asked);
  const back = loadState(storage);
  assert.deepEqual(back.draws, { tarot: draw });
  assert.deepEqual(run(back, { type: 'drawSettled', surface: 'tarot', epoch: 0, number: 'another' }).draws, { tarot: draw });
  assert.deepEqual(run(back, { type: 'drawSettled', surface: 'tarot', epoch: 0, number: 'n-1' }).draws, {});
});

test('a draw number goes with the session it belongs to, and a broken one is not read', () => {
  const draw = { number: 'n-1', of: '{}' };
  const mine = run(EMPTY_STATE, { type: 'owner', userId: 'usr_1' }, { type: 'drawOpened', surface: 'natal', epoch: 0, draw });
  const left = run(mine, { type: 'owner', userId: null });
  assert.deepEqual(left.draws, {});
  assert.deepEqual(run(left, { type: 'drawOpened', surface: 'natal', epoch: 0, draw }).draws, {}, 'asked before signing out');
  const storage = new MemoryStorage();
  storage.setItem(SESSION_KEY, JSON.stringify({ version: 1, state: { draws: { tarot: { number: 5, of: 'x' }, nothing: draw } } }));
  assert.deepEqual(loadState(storage).draws, {});
});
