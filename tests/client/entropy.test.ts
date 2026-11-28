import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import test from 'node:test';
import {
  MAX_SAMPLES, RITUAL_TARGET, createEntropyCollector,
} from '../../client/features/draw/entropy/collector';

const subtle = webcrypto.subtle as unknown as SubtleCrypto;

async function digestOf(points: Array<[number, number, number]>, drawTime = 1000) {
  const collector = createEntropyCollector(subtle);
  for (const [x, y, t] of points) collector.add(x, y, t);
  return collector.digest(drawTime);
}

test('produces a 64-character hex digest that depends only on what was collected', async () => {
  const gesture: Array<[number, number, number]> = [[1, 2, 10.5], [3, 4, 20.25]];
  const first = await digestOf(gesture);
  assert.match(first ?? '', /^[0-9a-f]{64}$/);
  assert.equal(await digestOf(gesture), first);
});

test('position, timing and the draw click all change the digest', async () => {
  const base = await digestOf([[1, 2, 10]]);
  assert.notEqual(await digestOf([[1, 3, 10]]), base);
  assert.notEqual(await digestOf([[1, 2, 11]]), base);
  assert.notEqual(await digestOf([[1, 2, 10]], 1001), base);
});

test('the draw click alone still gives a digest when no gesture was made', async () => {
  assert.match(await digestOf([]) ?? '', /^[0-9a-f]{64}$/);
});

test('standing still adds nothing', () => {
  const collector = createEntropyCollector(subtle);
  assert.equal(collector.add(5, 5, 1), true);
  assert.equal(collector.add(5, 5, 2), false);
  assert.equal(collector.add(6, 5, 3), true);
  assert.equal(collector.size, 2);
});

test('keeps only the most recent samples', async () => {
  const collector = createEntropyCollector(subtle);
  for (let i = 0; i < MAX_SAMPLES + 20; i += 1) collector.add(i, i, i);
  assert.equal(collector.size, MAX_SAMPLES);
  const latest = createEntropyCollector(subtle);
  for (let i = 20; i < MAX_SAMPLES + 20; i += 1) latest.add(i, i, i);
  assert.equal(await collector.digest(1), await latest.digest(1));
  assert.ok(RITUAL_TARGET < MAX_SAMPLES);
});

test('reset starts a fresh gesture', async () => {
  const collector = createEntropyCollector(subtle);
  collector.add(1, 1, 1);
  collector.reset();
  assert.equal(collector.size, 0);
  assert.equal(collector.add(1, 1, 2), true);
});

test('gives no digest when Web Crypto is unavailable or fails', async () => {
  assert.equal(await createEntropyCollector(null).digest(1), undefined);
  const broken = { digest: () => Promise.reject(new Error('blocked')) } as unknown as SubtleCrypto;
  assert.equal(await createEntropyCollector(broken).digest(1), undefined);
});
