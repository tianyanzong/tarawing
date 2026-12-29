import type { AspectType, ChartAspect, ChartPlanet, NatalChartResult, ZodiacPoint } from '@/lib/types';
import { SIGNS, SIGN_GLYPHS, planetGlyph, showsRetrograde } from './glyphs';
import { orbText } from './OrbValue';
import { pointAt, spreadLabels } from './wheelGeometry';

const SIZE = 440;
const CENTRE = SIZE / 2;
// Radii from the rim inwards.
const SINGLE = {
  angleLabel: 206, outer: 190, zodiac: 160, planetEdge: 160, tick: 152, planet: 137, degree: 118,
  houseNumber: 100, aspects: 88,
};
// A second ring of planets sits inside the zodiac and pushes the chart inwards.
const OUTER_PLANET = 142;
const DOUBLE = {
  ...SINGLE, planetEdge: 124, tick: 117, planet: 103, houseNumber: 81, aspects: 70,
};
/** Degrees between planet glyphs so that neighbours never overlap. */
const SINGLE_GAP = 12.5; // leaves room for the larger degree text on phones
const INNER_GAP = 12;
const OUTER_GAP = 9;
const ANGLE_GAP = 11;
const ASPECT_TYPES: AspectType[] = ['conjunction', 'sextile', 'square', 'trine', 'opposition'];

interface WheelAspect {
  type: AspectType;
  orb: number;
  phase?: ChartAspect['phase'];
  a: string;
  b: string;
  /** The name of the point at each end, by ring. */
  inner: string;
  outer: string;
}

interface ChartWheelProps {
  chart: NatalChartResult;
  /** Transits or a second person, drawn around the chart. */
  outer?: {
    planets: ChartPlanet[];
    aspects: WheelAspect[];
    /** A second person's angles; transits have none. */
    ascendant?: ZodiacPoint | null;
    midheaven?: ZodiacPoint | null;
  };
}

const describe = (planet: ChartPlanet, house: number | null) => (
  `${planet.body} in ${planet.sign} ${planet.degreeInSign}°${house ? `, house ${house}` : ''}${showsRetrograde(planet) ? ', retrograde' : ''}`
);

function Glyph({ planet }: { planet: ChartPlanet }) {
  return (
    <>
      {planetGlyph(planet.body)}
      {showsRetrograde(planet) && <tspan className="chart-wheel__retrograde" dy="-5">℞</tspan>}
    </>
  );
}

export default function ChartWheel({ chart, outer }: ChartWheelProps) {
  const R = outer ? DOUBLE : SINGLE;
  const planets = chart.planets ?? [];
  const outerPlanets = outer?.planets ?? [];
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
  const shownAt = spreadLabels(planets.map((planet) => planet.longitude), outer ? INNER_GAP : SINGLE_GAP);
  const outerShownAt = spreadLabels(outerPlanets.map((planet) => planet.longitude), OUTER_GAP);
  // Aspects can end on a body or on one of the angles.
  const longitudeOf = new Map(planets.map((planet) => [planet.body, planet.longitude]));
  if (chart.ascendant) longitudeOf.set('Ascendant', chart.ascendant.longitude);
  if (chart.midheaven) longitudeOf.set('Midheaven', chart.midheaven.longitude);
  const outerLongitudeOf = new Map(outerPlanets.map((planet) => [planet.body, planet.longitude]));
  if (outer?.ascendant) outerLongitudeOf.set('Ascendant', outer.ascendant.longitude);
  if (outer?.midheaven) outerLongitudeOf.set('Midheaven', outer.midheaven.longitude);
  const lines = outer
    ? outer.aspects.map((aspect) => ({
      ...aspect, from: longitudeOf.get(aspect.inner), to: outerLongitudeOf.get(aspect.outer),
    }))
    : (chart.aspects ?? []).map((aspect) => ({
      ...aspect, from: longitudeOf.get(aspect.a), to: longitudeOf.get(aspect.b),
    }));
  const angles = [
    { name: 'ASC', point: chart.ascendant, second: false },
    { name: 'MC', point: chart.midheaven, second: false },
    { name: 'ASC', point: outer?.ascendant, second: true },
    { name: 'MC', point: outer?.midheaven, second: true },
  ].flatMap(({ point, ...angle }) => (point ? [{ ...angle, longitude: point.longitude }] : []));
  // Two people's angles can nearly coincide, so their labels are spread too.
  const angleLabelAt = spreadLabels(angles.map((angle) => angle.longitude), ANGLE_GAP);

  return (
    <figure className="chart-figure">
      <svg
        className={`chart-wheel${outer ? ' chart-wheel--double' : ''}`}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={outer
          ? 'Comparison chart wheel with an inner and an outer ring. The tables below list the same positions.'
          : 'Natal chart wheel. The tables below list the same positions.'}
      >
        <circle className="chart-wheel__face" cx={CENTRE} cy={CENTRE} r={R.outer} />
        <circle className="chart-wheel__ring" cx={CENTRE} cy={CENTRE} r={R.zodiac} />
        {outer && <circle className="chart-wheel__ring" cx={CENTRE} cy={CENTRE} r={R.planetEdge} />}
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
              <line {...spoke(cusp.longitude, R.aspects, isAngle ? R.outer : R.planetEdge)} />
              <text className="chart-wheel__house-number" {...label(cusp.longitude + width / 2, R.houseNumber)}>
                {cusp.house}
              </text>
            </g>
          );
        })}

        {angles.map(({ name, longitude, second }, index) => (second ? (
          <g key={`second-${name}`} className="chart-wheel__outer-angle">
            <line {...spoke(longitude, DOUBLE.planetEdge, R.outer)} />
            <text {...label(angleLabelAt[index], R.angleLabel)}>{name}</text>
          </g>
        ) : (
          <text key={name} className="chart-wheel__angle" {...label(angleLabelAt[index], R.angleLabel)}>{name}</text>
        )))}

        {lines.map(({ a, b, type, orb, phase, from, to }) => {
          if (from === undefined || to === undefined) return null;
          const start = at(from, R.aspects);
          const end = at(to, R.aspects);
          const line = { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
          return (
            <g key={`${a}-${b}`} className="chart-wheel__aspect" data-pair={`${a}-${b}`}>
              <title>{`${a} ${type} ${b} (orb ${orbText({ orb, phase })})`}</title>
              <line className={`chart-aspect-line chart-aspect-line--${type}`} {...line} />
              <line className="chart-wheel__hit" {...line} />
            </g>
          );
        })}

        {planets.map((planet, index) => {
          const tick = at(planet.longitude, R.planetEdge);
          const turn = at(planet.longitude, R.tick);
          const glyph = at(shownAt[index], R.planet + 10);
          return (
            <g key={planet.body} className="chart-wheel__planet">
              <title>{describe(planet, planet.house)}</title>
              {/* The tick marks the true degree; the leader runs to the spread-out glyph. */}
              <line x1={tick.x} y1={tick.y} x2={turn.x} y2={turn.y} />
              <line x1={turn.x} y1={turn.y} x2={glyph.x} y2={glyph.y} />
              <text {...label(shownAt[index], R.planet)}><Glyph planet={planet} /></text>
              {/* With two rings there is no room for degrees; the tables carry them. */}
              {!outer && (
                <text className="chart-wheel__degree" {...label(shownAt[index], R.degree)}>
                  {Math.floor(planet.degreeInSign)}°
                </text>
              )}
            </g>
          );
        })}

        {outerPlanets.map((planet, index) => (
          <g key={planet.body} className="chart-wheel__outer">
            <title>{`Outer ring: ${describe(planet, null)}`}</title>
            <line {...spoke(planet.longitude, SINGLE.zodiac, SINGLE.zodiac - 6)} />
            <text {...label(outerShownAt[index], OUTER_PLANET)}><Glyph planet={planet} /></text>
          </g>
        ))}
      </svg>
      {lines.length > 0 && (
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
