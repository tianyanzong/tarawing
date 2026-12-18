'use strict';
// Draws a chart wheel into a PDF with lines and text. The layout follows
// client/features/astrology/ChartWheel.tsx, in its 440-unit square.
const { pointAt, spreadLabels } = require('../domain/astrology/wheel');

const SIZE = 440;
const CENTRE = SIZE / 2;
const SINGLE = { angleLabel: 206, outer: 190, zodiac: 160, planetEdge: 160, tick: 152, planet: 137, degree: 118, houseNumber: 100, aspects: 88 };
const OUTER_PLANET = 142;
const DOUBLE = { ...SINGLE, planetEdge: 124, tick: 117, planet: 103, houseNumber: 81, aspects: 70 };
const GAPS = { single: 12.5, inner: 12, outer: 9, angle: 11 };

const SIGN_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
const PLANET_GLYPHS = {
  Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄',
  Uranus: '♅', Neptune: '♆', Pluto: '♇', Chiron: '⚷', 'North Node': '☊',
};
const ASPECTS = [
  { type: 'conjunction', colour: '#6B5D46', dash: null },
  { type: 'sextile', colour: '#2F7F86', dash: 3 },
  { type: 'square', colour: '#B8434F', dash: null },
  { type: 'trine', colour: '#2F7F86', dash: null },
  { type: 'opposition', colour: '#241D14', dash: null },
];
const COLOUR = { ink: '#241D14', muted: '#6B5D46', accent: '#B8434F', outer: '#2F7F86', face: '#FBF6EA' };
/** Height of the legend under the wheel, in page units. */
const LEGEND = 22;

const glyphOf = (body) => PLANET_GLYPHS[body] ?? body.slice(0, 2);

/**
 * Draws `model` (see wheelModel) with its top left at (left, top), `size` wide.
 * `fonts.symbols` has the zodiac and planet signs; `fonts.sun` has the Sun's.
 * Returns the height used, the legend included.
 */
function drawWheel(doc, model, { left, top, size, fonts }) {
  const { chart, outer } = model;
  const k = size / SIZE;
  const R = outer ? DOUBLE : SINGLE;
  const anchor = chart.ascendant?.longitude ?? 0;
  const at = (longitude, radius) => {
    const p = pointAt(longitude, anchor, radius, CENTRE);
    return { x: left + p.x * k, y: top + p.y * k };
  };
  const line = (from, to, radiusFrom, radiusTo) => {
    const a = at(from, radiusFrom);
    const b = at(to ?? from, radiusTo);
    doc.moveTo(a.x, a.y).lineTo(b.x, b.y);
  };
  const text = (value, font, fontSize, longitude, radius, colour) => {
    const p = at(longitude, radius);
    doc.font(font).fontSize(fontSize * k).fillColor(colour);
    const width = doc.widthOfString(value);
    const height = doc.currentLineHeight();
    doc.text(value, p.x - width / 2, p.y - height / 2, { lineBreak: false });
  };
  const circle = (radius, colour, width = 0.6) => {
    doc.lineWidth(width).strokeColor(colour).circle(left + CENTRE * k, top + CENTRE * k, radius * k).stroke();
  };

  doc.save();
  doc.circle(left + CENTRE * k, top + CENTRE * k, R.outer * k).fill(COLOUR.face);
  circle(R.outer, COLOUR.ink, 0.9);
  circle(R.zodiac, COLOUR.muted);
  if (outer) circle(R.planetEdge, COLOUR.muted);
  circle(R.aspects, COLOUR.muted);

  SIGN_GLYPHS.forEach((glyph, index) => {
    doc.lineWidth(0.4).strokeColor(COLOUR.muted);
    line(index * 30, null, R.zodiac, R.outer);
    doc.stroke();
    text(glyph, fonts.symbols, 17, index * 30 + 15, (R.zodiac + R.outer) / 2, COLOUR.ink);
  });

  const cusps = chart.houses?.cusps || [];
  cusps.forEach((cusp, index) => {
    const next = cusps[(index + 1) % cusps.length].longitude;
    const middle = cusp.longitude + (((next - cusp.longitude) % 360) + 360) % 360 / 2;
    const isAngle = index % 3 === 0;
    doc.lineWidth(isAngle ? 1 : 0.4).strokeColor(isAngle ? COLOUR.accent : COLOUR.muted);
    line(cusp.longitude, null, R.aspects, isAngle ? R.outer : R.planetEdge);
    doc.stroke();
    text(String(cusp.house), 'Helvetica', 9, middle, R.houseNumber, COLOUR.muted);
  });

  const angles = [
    { name: 'ASC', point: chart.ascendant, second: false },
    { name: 'MC', point: chart.midheaven, second: false },
    { name: 'ASC', point: outer?.ascendant, second: true },
    { name: 'MC', point: outer?.midheaven, second: true },
  ].flatMap(({ point, ...angle }) => (point ? [{ ...angle, longitude: point.longitude }] : []));
  const angleAt = spreadLabels(angles.map((angle) => angle.longitude), GAPS.angle);
  angles.forEach(({ name, longitude, second }, index) => {
    if (second) {
      doc.lineWidth(1).strokeColor(COLOUR.outer);
      line(longitude, null, DOUBLE.planetEdge, R.outer);
      doc.stroke();
    }
    text(name, 'Helvetica-Bold', 11, angleAt[index], R.angleLabel, second ? COLOUR.outer : COLOUR.accent);
  });

  // Aspect lines end on a body or on one of the angles.
  const longitudes = (chartOrRing) => {
    const map = new Map((chartOrRing.planets || []).map((planet) => [planet.body, planet.longitude]));
    if (chartOrRing.ascendant) map.set('Ascendant', chartOrRing.ascendant.longitude);
    if (chartOrRing.midheaven) map.set('Midheaven', chartOrRing.midheaven.longitude);
    return map;
  };
  const inner = longitudes(chart);
  const ring = outer ? longitudes(outer) : inner;
  const aspects = outer ? outer.aspects : (chart.aspects || []);
  for (const aspect of aspects) {
    const from = inner.get(outer ? aspect.inner : aspect.a);
    const to = ring.get(outer ? aspect.outer : aspect.b);
    const style = ASPECTS.find((entry) => entry.type === aspect.type);
    if (from === undefined || to === undefined || !style) continue;
    doc.lineWidth(0.7).strokeColor(style.colour);
    if (style.dash) doc.dash(style.dash, { space: 2 });
    line(from, to, R.aspects, R.aspects);
    doc.stroke().undash();
  }

  const planets = chart.planets || [];
  const shownAt = spreadLabels(planets.map((planet) => planet.longitude), outer ? GAPS.inner : GAPS.single);
  planets.forEach((planet, index) => {
    doc.lineWidth(0.5).strokeColor(COLOUR.muted);
    line(planet.longitude, null, R.planetEdge, R.tick);
    doc.stroke();
    const turn = at(planet.longitude, R.tick);
    const glyph = at(shownAt[index], R.planet + 10);
    doc.moveTo(turn.x, turn.y).lineTo(glyph.x, glyph.y).stroke();
    text(glyphOf(planet.body), planet.body === 'Sun' ? fonts.sun : fonts.symbols, 17, shownAt[index], R.planet, COLOUR.ink);
    if (planet.retrograde && planet.body !== 'North Node') {
      text('R', 'Helvetica-Bold', 7, shownAt[index] + 4.5, R.planet + 4, COLOUR.accent);
    }
    if (!outer) text(`${Math.floor(planet.degreeInSign)}°`, 'Helvetica', 8.5, shownAt[index], R.degree, COLOUR.muted);
  });

  const outerPlanets = outer?.planets || [];
  const outerAt = spreadLabels(outerPlanets.map((planet) => planet.longitude), GAPS.outer);
  outerPlanets.forEach((planet, index) => {
    doc.lineWidth(0.5).strokeColor(COLOUR.outer);
    line(planet.longitude, null, SINGLE.zodiac, SINGLE.zodiac - 6);
    doc.stroke();
    text(glyphOf(planet.body), planet.body === 'Sun' ? fonts.sun : fonts.symbols, 15, outerAt[index], OUTER_PLANET, COLOUR.outer);
  });
  doc.restore();

  // The legend: each kind of aspect line, with its name.
  const used = new Set(aspects.map((aspect) => aspect.type));
  const kinds = ASPECTS.filter((entry) => used.has(entry.type));
  const width = kinds.length * 78;
  let x = left + (size - width) / 2;
  const y = top + size + 8;
  doc.save();
  for (const kind of kinds) {
    doc.lineWidth(1.2).strokeColor(kind.colour);
    if (kind.dash) doc.dash(kind.dash, { space: 2 });
    doc.moveTo(x, y + 4).lineTo(x + 18, y + 4).stroke().undash();
    doc.font('Helvetica').fontSize(8).fillColor(COLOUR.muted).text(kind.type, x + 22, y, { lineBreak: false });
    x += 78;
  }
  doc.restore();
  return size + LEGEND;
}

module.exports = { LEGEND, drawWheel };
