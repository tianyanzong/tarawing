import assert from 'node:assert/strict';
import test from 'node:test';
import { drawEnded, drawNumber } from '../../client/features/readings/drawNumber';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('a draw whose answer was lost is asked for again under its number', () => {
  const first = drawNumber('tarot', 0, { type: 'tarot', question: 'Q', entropy: 'a' });
  assert.match(first, UUID);
  drawEnded('tarot', 0);
  assert.equal(drawNumber('tarot', 0, { type: 'tarot', question: 'Q', entropy: 'b' }), first, 'a new gesture is still the same draw');
  drawEnded('tarot', 503);
  assert.equal(drawNumber('tarot', 0, { type: 'tarot', question: 'Q' }), first);
});

test('another question, another session or a settled draw gets a new number', () => {
  const first = drawNumber('spreads', 0, { type: 'hexagram', question: 'Q' });
  assert.notEqual(drawNumber('spreads', 0, { type: 'hexagram', question: 'R' }), first);
  const second = drawNumber('spreads', 0, { type: 'hexagram', question: 'Q' });
  assert.notEqual(drawNumber('spreads', 1, { type: 'hexagram', question: 'Q' }), second);
  for (const status of [201, 409, 422]) {
    const before = drawNumber('spreads', 1, { type: 'hexagram' });
    drawEnded('spreads', status);
    assert.notEqual(drawNumber('spreads', 1, { type: 'hexagram' }), before, String(status));
  }
});
