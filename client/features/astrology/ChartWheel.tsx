import type { AspectType, NatalChartResult } from '@/lib/types';
import { SIGNS, SIGN_GLYPHS, planetGlyph, showsRetrograde } from './glyphs';
import { pointAt, spreadLabels } from './wheelGeometry';

const SIZE = 440;
const CENTRE = SIZE / 2;
// Radii from the rim inwards.
const R = {
  angleLabel: 206, outer: 190, zodiac: 160, tick: 152, planet: 137, degree: 118, houseNumber: 100, aspects: 88,
};
/** Degrees between planet glyphs so that neighbours never overlap, even with the larger phone text. */
const PLANET_GAP = 12.5;
const ASPECT_TYPES: AspectType[] = ['conjunction', 'sextile', 'square', 'trine', 'opposition'];

export default function ChartWheel({ chart }: { chart: NatalChartResult }) {
  const planets = chart.planets ?? [];
  const aspects = chart.aspects ?? [];
  const cusps = chart.houses?.cusps ?? [];
  // The Ascendant belongs on the left; without one, 0° Aries goes there.
  const anchor = chart.ascendant?.longitude ?? 0;
  const at = (longitude: number, radius: number) => pointAt(longitude, anchor, radius, CENTRE);
  const spoke = (longitude: number, from: number, to: number) => {
    const start = at(longitude, from);
    const end = at(longitude, to);
    return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
  };
  const label = (longitude: number, radius: number) => ({
    ...at(longitude, radius), textAnchor: 'middle' as const, dominantBaseline: 'central' as const,
  });
  const shownAt = spreadLabels(planets.map((planet) => planet.longitude), PLANET_GAP);
  // Aspects can end on a body or on one of the angles.
  const longitudeOf = new Map(planets.map((planet) => [planet.body, planet.longitude]));
  if (chart.ascendant) longitudeOf.set('Ascendant', chart.ascendant.longitude);
  if (chart.midheaven) longitudeOf.set('Midheaven', chart.midheaven.longitude);
  const angles = [
    { name: 'ASC', point: chart.ascendant },
    { name: 'MC', point: chart.midheaven },
  ];

  return (
    <figure style={{ margin: 0 }}>
      <svg
        className="chart-wheel"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label="Natal chart wheel. The tables below list the same positions."
      >
        <circle className="chart-wheel__face" cx={CENTRE} cy={CENTRE} r={R.outer} />
        <circle className="chart-wheel__ring" cx={CENTRE} cy={CENTRE} r={R.zodiac} />
        <circle className="chart-wheel__ring" cx={CENTRE} cy={CENTRE} r={R.aspects} />

        {SIGNS.map((sign, index) => (
          <g key={sign}>
            <title>{sign}</title>
            <line className="chart-wheel__divider" {...spoke(index * 30, R.zodiac, R.outer)} />
            <text className="chart-wheel__sign" {...label(index * 30 + 15, (R.zodiac + R.outer) / 2)}>
              {SIGN_GLYPHS[index]}
            </text>
          </g>
        ))}

        {cusps.map((cusp, index) => {
          const next = cusps[(index + 1) % cusps.length].longitude;
          const width = (next - cusp.longitude + 360) % 360;
          const isAngle = index % 3 === 0;
          return (
            <g key={cusp.house} className={`chart-wheel__cusp${isAngle ? ' is-angle' : ''}`}>
              <line {...spoke(cusp.longitude, R.aspects, isAngle ? R.outer : R.zodiac)} />
              <text className="chart-wheel__house-number" {...label(cusp.longitude + width / 2, R.houseNumber)}>
                {cusp.house}
              </text>
            </g>
          );
        })}

        {angles.map(({ name, point }) => point && (
          <text key={name} className="chart-wheel__angle" {...label(point.longitude, R.angleLabel)}>{name}</text>
        ))}

        {aspects.map((aspect) => {
          const from = at(longitudeOf.get(aspect.a) ?? 0, R.aspects);
          const to = at(longitudeOf.get(aspect.b) ?? 0, R.aspects);
          const line = { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
          return (
            <g key={`${aspect.a}-${aspect.b}`} className="chart-wheel__aspect" data-pair={`${aspect.a}-${aspect.b}`}>
              <title>{`${aspect.a} ${aspect.type} ${aspect.b} (orb ${aspect.orb}°)`}</title>
              <line className={`chart-aspect-line chart-aspect-line--${aspect.type}`} {...line} />
              <line className="chart-wheel__hit" {...line} />
            </g>
          );
        })}

        {planets.map((planet, index) => {
          const tick = at(planet.longitude, R.zodiac);
          const turn = at(planet.longitude, R.tick);
          const glyph = at(shownAt[index], R.planet + 10);
          return (
            <g key={planet.body} className="chart-wheel__planet">
              <title>
                {`${planet.body} in ${planet.sign} ${planet.degreeInSign}°${planet.house ? `, house ${planet.house}` : ''}${showsRetrograde(planet) ? ', retrograde' : ''}`}
              </title>
              {/* The tick marks the true degree; the leader runs to the spread-out glyph. */}
              <line x1={tick.x} y1={tick.y} x2={turn.x} y2={turn.y} />
              <line x1={turn.x} y1={turn.y} x2={glyph.x} y2={glyph.y} />
              <text {...label(shownAt[index], R.planet)}>
                {planetGlyph(planet.body)}
                {showsRetrograde(planet) && <tspan className="chart-wheel__retrograde" dy="-5">℞</tspan>}
              </text>
              <text className="chart-wheel__degree" {...label(shownAt[index], R.degree)}>
                {Math.floor(planet.degreeInSign)}°
              </text>
            </g>
          );
        })}
      </svg>
      {aspects.length > 0 && (
        <ul className="chart-legend" aria-label="Aspect line styles">
          {ASPECT_TYPES.map((type) => (
            <li key={type}>
              <svg width="28" height="8" aria-hidden="true">
                <line className={`chart-aspect-line chart-aspect-line--${type}`} x1="0" y1="4" x2="28" y2="4" />
              </svg>
              {type}
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
