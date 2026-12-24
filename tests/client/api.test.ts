import assert from 'node:assert/strict';
import test from 'node:test';
import { api, ApiError } from '../../client/lib/api';

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

test('a server that does not answer is given up on, and says so', async (t) => {
  t.mock.method(globalThis, 'fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
  }));
  await assert.rejects(api.get('/api/x', false, { timeoutMs: 20 }), (error: ApiError) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 0);
    assert.match(error.message, /too long/);
    return true;
  });
});

test('the cookie goes along only while somebody is signed in, or signing in', async (t) => {
  const kept = new Map<string, string>();
  const localStorage = { getItem: (key: string) => kept.get(key) ?? null };
  Object.defineProperty(globalThis, 'window', { value: { localStorage }, configurable: true });
  t.after(() => { delete (globalThis as { window?: unknown }).window; });
  const fetching = t.mock.method(globalThis, 'fetch', async (_url: string, _init: RequestInit) => answer(200, { data: null }));
  const last = () => fetching.mock.calls.at(-1)!.arguments[1] as RequestInit;

  await api.post('/api/readings', {});
  assert.equal(last().credentials, 'omit');
  assert.equal((last().headers as Record<string, string>)['X-Tarawing-Client'], 'web');
  await api.post('/api/auth/login', {}, false, { startsSession: true });
  assert.equal(last().credentials, 'same-origin');
  kept.set('tarawing_user_session', '1');
  await api.get('/api/readings');
  assert.equal(last().credentials, 'same-origin');
  await api.get('/api/admin/me', true);
  assert.equal(last().credentials, 'omit', 'a customer is not an admin');
});

test('a lost connection is told apart from a refusal', async (t) => {
  const fetching = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(api.post('/api/x', {}), (error: ApiError) => error.status === 0 && /could not be reached/i.test(error.message));

  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  t.after(() => { delete (globalThis as { navigator?: unknown }).navigator; });
  await assert.rejects(api.post('/api/x', {}), (error: ApiError) => error.status === 0 && /offline/.test(error.message));

  fetching.mock.mockImplementation(async () => answer(409, { error: 'Taken.', details: { code: 'X' } }));
  await assert.rejects(api.post('/api/x', {}), (error: ApiError) => error.status === 409 && error.message === 'Taken.');
});
