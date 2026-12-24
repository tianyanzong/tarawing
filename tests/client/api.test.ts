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

test('a lost connection is told apart from a refusal', async (t) => {
  const fetching = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(api.post('/api/x', {}), (error: ApiError) => error.status === 0 && /could not be reached/i.test(error.message));

  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  t.after(() => { delete (globalThis as { navigator?: unknown }).navigator; });
  await assert.rejects(api.post('/api/x', {}), (error: ApiError) => error.status === 0 && /offline/.test(error.message));

  fetching.mock.mockImplementation(async () => answer(409, { error: 'Taken.', details: { code: 'X' } }));
  await assert.rejects(api.post('/api/x', {}), (error: ApiError) => error.status === 409 && error.message === 'Taken.');
});
