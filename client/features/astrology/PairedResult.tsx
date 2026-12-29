import { memo } from 'react';
import type {
  ChartAspect, ChartPlanet, HouseOverlay, SynastryResult, TransitResult,
} from '@/lib/types';
import ChartWheel from './ChartWheel';
import OrbValue, { PhaseNote } from './OrbValue';
import { planetGlyph, showsRetrograde } from './glyphs';
import JumpToReport from '@/features/report/JumpToReport';

function PositionTable({ title, planets, houseLabel }: { title: string; planets: ChartPlanet[]; houseLabel: string }) {
  const hasHouses = planets.some((planet) => planet.house !== null);
  return (
    <div>
      <table className="data-table">
        <caption>{title}</caption>
        <thead><tr><th>Planet</th><th>Sign</th><th>Degree</th>{hasHouses && <th>{houseLabel}</th>}</tr></thead>
        <tbody>
          {planets.map((planet) => (
            <tr key={planet.body}>
              <td>
                <span aria-hidden="true">{planetGlyph(planet.body)} </span>{planet.body}
                {showsRetrograde(planet) && <> <span className="tag">retrograde</span></>}
              </td>
              <td>{planet.sign}</td>
              <td>{planet.degreeInSign}°</td>
              {hasHouses && <td>{planet.house}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AspectTable({ title, aspects, columns }: { title: string; aspects: ChartAspect[]; columns: [string, string] }) {
  return (
    <div>
      <table className="data-table">
        <caption>{title}</caption>
        <thead><tr><th>{columns[0]}</th><th>Aspect</th><th>{columns[1]}</th><th>Orb</th></tr></thead>
        <tbody>
          {aspects.map((aspect) => (
            <tr key={`${aspect.a}-${aspect.b}`}>
              <td>{aspect.a}</td><td>{aspect.type}</td><td>{aspect.b}</td><td><OrbValue aspect={aspect} /></td>
            </tr>
          ))}
          {aspects.length === 0 && <tr><td colSpan={4}>No close aspects.</td></tr>}
        </tbody>
      </table>
      <PhaseNote aspects={aspects} />
    </div>
  );
}

function OverlayTable({ guest, host, entries }: { guest: string; host: string; entries: HouseOverlay[] | null }) {
  if (!entries) return <p className="form-note">{host} has no houses without a birth time and place.</p>;
  return (
    <div>
      <table className="data-table">
        <caption>{`${guest}'s planets in ${host}'s houses`}</caption>
        <thead><tr><th>Planet</th><th>House</th></tr></thead>
        <tbody>
          {entries.map((entry) => <tr key={entry.body}><td>{entry.body}</td><td>{entry.house}</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}

function Caveats({ caveats }: { caveats: string[] }) {
  return (
    <>
      <JumpToReport />
      {caveats.map((caveat) => <p key={caveat} className="form-error">{caveat}</p>)}
    </>
  );
}

function TransitView({ result }: { result: TransitResult }) {
  const { natal, transit, aspects } = result;
  return (
    <>
      <Caveats caveats={result.caveats} />
      <p className="form-note mb-8">
        Inner ring: birth chart. Outer ring: {transit.date}.
      </p>
      <ChartWheel
        chart={natal}
        outer={{
          planets: transit.planets,
          // Transit aspects run from the moving body to the birth chart.
          aspects: aspects.map((aspect) => ({ ...aspect, inner: aspect.b, outer: aspect.a })),
        }}
      />
      <div className="chart-tables">
        <AspectTable title="Transit aspects" aspects={aspects} columns={['Transiting', 'Birth chart']} />
        <PositionTable title="Transit positions" planets={transit.planets} houseLabel="Birth house" />
        <PositionTable title="Birth chart positions" planets={natal.planets ?? []} houseLabel="House" />
      </div>
    </>
  );
}

function SynastryView({ result }: { result: SynastryResult }) {
  const { first, second, aspects, overlays } = result;
  return (
    <>
      <Caveats caveats={result.caveats} />
      <p className="form-note mb-8">
        Inner ring: {first.name}. Outer ring: {second.name}.
        {second.chart.ascendant && ` Blue ASC and MC belong to ${second.name}.`}
      </p>
      <ChartWheel
        chart={first.chart}
        outer={{
          planets: second.chart.planets ?? [],
          ascendant: second.chart.ascendant,
          midheaven: second.chart.midheaven,
          aspects: aspects.map((aspect) => ({ ...aspect, inner: aspect.a, outer: aspect.b })),
        }}
      />
      <div className="chart-tables">
        <AspectTable title="Aspects between the charts" aspects={aspects} columns={[first.name, second.name]} />
        <OverlayTable guest={first.name} host={second.name} entries={overlays.firstInSecond} />
        <OverlayTable guest={second.name} host={first.name} entries={overlays.secondInFirst} />
        <PositionTable title={`${first.name}'s positions`} planets={first.chart.planets ?? []} houseLabel="House" />
        <PositionTable title={`${second.name}'s positions`} planets={second.chart.planets ?? []} houseLabel="House" />
      </div>
    </>
  );
}

function PairedResult({ result }: { result: TransitResult | SynastryResult }) {
  return (
    <div className="mb-20">
      {result.kind === 'transit' ? <TransitView result={result} /> : <SynastryView result={result} />}
    </div>
  );
}

// The form above it changes with every key pressed; drawing the chart again each time is felt on a phone.
export default memo(PairedResult);
