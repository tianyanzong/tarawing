const norm360 = (degrees: number) => ((degrees % 360) + 360) % 360;

/** The shorter angle between two longitudes. */
export const arcDistance = (a: number, b: number) => Math.abs(norm360(a - b + 180) - 180);

/**
 * SVG position of a zodiac longitude. `anchor` is drawn at the left (where the
 * Ascendant belongs) and longitudes increase anticlockwise.
 */
export function pointAt(longitude: number, anchor: number, radius: number, centre: number) {
  const angle = ((180 + longitude - anchor) * Math.PI) / 180;
  return { x: centre + radius * Math.cos(angle), y: centre - radius * Math.sin(angle) };
}

/** Closest non-decreasing sequence by least squares (pool adjacent violators). */
function nonDecreasing(values: number[]) {
  const blocks: Array<{ sum: number; size: number }> = [];
  for (const value of values) {
    let block = { sum: value, size: 1 };
    let previous = blocks[blocks.length - 1];
    while (previous && previous.sum / previous.size > block.sum / block.size) {
      blocks.pop();
      block = { sum: previous.sum + block.sum, size: previous.size + block.size };
      previous = blocks[blocks.length - 1];
    }
    blocks.push(block);
  }
  return blocks.flatMap((block) => new Array<number>(block.size).fill(block.sum / block.size));
}

/**
 * Longitudes at which to draw labels so none are closer than `minGap` degrees,
 * keeping their order and moving them as little as possible. Returned in the
 * order given.
 */
export function spreadLabels(longitudes: number[], minGap: number): number[] {
  const count = longitudes.length;
  if (count < 2) return longitudes.slice();
  const gap = Math.min(minGap, 360 / count);
  const sorted = longitudes
    .map((longitude, index) => ({ index, at: norm360(longitude) }))
    .sort((a, b) => a.at - b.at);

  // Cut the circle at its widest empty stretch and treat the rest as a line.
  const before = (i: number) => norm360(sorted[i].at - sorted[(i + count - 1) % count].at);
  let start = 0;
  for (let i = 1; i < count; i += 1) if (before(i) > before(start)) start = i;
  const line = Array.from({ length: count }, (_, i) => {
    const item = sorted[(start + i) % count];
    return { index: item.index, at: sorted[start].at + norm360(item.at - sorted[start].at) };
  });

  // Requiring gaps of `gap` is the same as requiring `at - i * gap` not to fall.
  let placed = nonDecreasing(line.map((item, i) => item.at - i * gap)).map((value, i) => value + i * gap);
  // Too crowded to keep the ends apart: share the whole circle evenly.
  if (placed[count - 1] - placed[0] > 360 - gap + 1e-9) {
    const mean = line.reduce((sum, item) => sum + item.at, 0) / count;
    placed = line.map((_, i) => mean + (i - (count - 1) / 2) * (360 / count));
  }

  const result = new Array<number>(count);
  line.forEach((item, i) => { result[item.index] = norm360(placed[i]); });
  return result;
}
