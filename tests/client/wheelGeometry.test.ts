import assert from 'node:assert/strict';
import test from 'node:test';
import { arcDistance, pointAt, spreadLabels } from '../../client/features/astrology/wheelGeometry';

const near = (actual: number, expected: number) => assert.ok(
  Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`,
);

test('the anchor longitude sits on the left and the zodiac runs anticlockwise', () => {
  const at = (longitude: number) => pointAt(longitude, 100, 50, 200);
  near(at(100).x, 150); near(at(100).y, 200);
  near(at(190).x, 200); near(at(190).y, 250); // a quarter on: at the bottom
  near(at(280).x, 250); near(at(280).y, 200);
  near(at(10).x, 200); near(at(10).y, 150);
});

test('labels that are already apart are not moved', () => {
  assert.deepEqual(spreadLabels([10, 100, 200], 9), [10, 100, 200]);
  assert.deepEqual(spreadLabels([], 9), []);
  assert.deepEqual(spreadLabels([42], 9), [42]);
});

function assertSpaced(labels: number[], minGap: number) {
  for (let i = 0; i < labels.length; i += 1) {
    for (let j = i + 1; j < labels.length; j += 1) {
      assert.ok(arcDistance(labels[i], labels[j]) >= minGap - 0.05, `${labels[i]} and ${labels[j]}`);
    }
  }
}

test('bunched planets are spread out around their own position, in order', () => {
  const labels = spreadLabels([100, 100, 101, 250], 9);
  assertSpaced(labels, 9);
  assert.ok(labels[0] < labels[1] && labels[1] < labels[2]);
  near(labels[3], 250);
  const centre = (labels[0] + labels[1] + labels[2]) / 3;
  assert.ok(Math.abs(centre - 100.33) < 1, `cluster drifted to ${centre}`);
});

test('a cluster across 0 degrees Aries is spread without jumping round the wheel', () => {
  const labels = spreadLabels([1, 358], 9);
  assertSpaced(labels, 9);
  assert.ok(arcDistance(labels[0], 1) < 6 && arcDistance(labels[1], 358) < 6, labels.join());
});

test('more labels than the gap allows are shared evenly instead of looping forever', () => {
  const labels = spreadLabels(Array.from({ length: 50 }, () => 5), 10);
  assertSpaced(labels, 360 / 50);
});
