import type { NatalChartResult } from '@/lib/types';
import OrbValue, { PhaseNote } from './OrbValue';
import { planetGlyph, showsRetrograde } from './glyphs';

const SYSTEM_LABELS = { placidus: 'Placidus houses', whole_sign: 'Whole-sign houses' };

/** The same data as the wheel, readable without it. */
export default function ChartTables({ chart }: { chart: NatalChartResult }) {
  const planets = chart.planets ?? [];
  const aspects = chart.aspects ?? [];
  const houses = chart.houses;
  const nodes = chart.nodes && [
    { name: 'North Node (mean)', point: chart.nodes.north },
    { name: 'South Node (mean)', point: chart.nodes.south },
    { name: 'True North Node', point: chart.nodes.trueNorth },
  ];

  return (
    <div className="chart-tables">
      <div>
        <table className="data-table">
          <caption>Planet positions</caption>
          <thead>
            <tr><th>Planet</th><th>Sign</th><th>Degree</th>{houses && <th>House</th>}</tr>
          </thead>
          <tbody>
            {planets.map((planet) => (
              <tr key={planet.body}>
                <td>
                  <span aria-hidden="true">{planetGlyph(planet.body)} </span>{planet.body}
                  {showsRetrograde(planet) && <> <span className="tag">retrograde</span></>}
                </td>
                <td>{planet.sign}</td>
                <td>{planet.degreeInSign}°</td>
                {houses && <td>{planet.house}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {houses && (
        <div>
          <table className="data-table">
            <caption>{SYSTEM_LABELS[houses.system]}</caption>
            <thead><tr><th>House</th><th>Cusp sign</th><th>Degree</th></tr></thead>
            <tbody>
              {houses.cusps.map((cusp) => (
                <tr key={cusp.house}><td>{cusp.house}</td><td>{cusp.sign}</td><td>{cusp.degreeInSign}°</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div>
        <table className="data-table">
          <caption>Aspects</caption>
          <thead><tr><th>Planets</th><th>Aspect</th><th>Orb</th></tr></thead>
          <tbody>
            {aspects.map((aspect) => (
              <tr key={`${aspect.a}-${aspect.b}`}>
                <td>{aspect.a} – {aspect.b}</td><td>{aspect.type}</td><td><OrbValue aspect={aspect} /></td>
              </tr>
            ))}
            {aspects.length === 0 && <tr><td colSpan={3}>No major aspects.</td></tr>}
          </tbody>
        </table>
        <PhaseNote aspects={aspects} />
      </div>
      {nodes && (
        <div>
          <table className="data-table">
            <caption>Lunar nodes</caption>
            <thead><tr><th>Node</th><th>Sign</th><th>Degree</th></tr></thead>
            <tbody>
              {nodes.map(({ name, point }) => (
                <tr key={name}><td>{name}</td><td>{point.sign}</td><td>{point.degreeInSign}°</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
