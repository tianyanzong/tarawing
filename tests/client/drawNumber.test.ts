import assert from 'node:assert/strict';
import test from 'node:test';
import { isSettled, openDraw } from '../../client/features/readings/drawNumber';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('a draw whose answer was lost is asked for again under its number', () => {
  const first = openDraw(undefined, { type: 'tarot', question: 'Q', entropy: 'a' });
  assert.match(first.number, UUID);
  assert.equal(openDraw(first, { type: 'tarot', question: 'Q', entropy: 'b' }), first, 'a new gesture is still the same draw');
});

test('another question, or nothing left open, gets a new number', () => {
  const first = openDraw(undefined, { type: 'hexagram', question: 'Q' });
  assert.notEqual(openDraw(first, { type: 'hexagram', question: 'R' }).number, first.number);
  assert.notEqual(openDraw(undefined, { type: 'hexagram', question: 'Q' }).number, first.number);
});

test('only a clear answer settles a draw', () => {
  for (const status of [0, 500, 503]) assert.equal(isSettled(status), false, String(status));
  for (const status of [201, 400, 409, 422]) assert.equal(isSettled(status), true, String(status));
});
