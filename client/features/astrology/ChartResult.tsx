import type { NatalChartResult, ZodiacPoint } from '@/lib/types';
import ChartTables from './ChartTables';
import ChartWheel from './ChartWheel';

function ZodiacRow({ label, point }: { label: string; point: ZodiacPoint | null | undefined }) {
  if (!point) return null;
  return (
    <div className="panel" style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span className="form-note">{label}</span>
        <span style={{ fontFamily: 'var(--font-tarot)', fontSize: 24, color: 'var(--gold-bright)' }}>{point.sign}</span>
      </div>
      <div className="form-note">{point.degreeInSign}° into {point.sign}</div>
      {point.precisionNote && <p className="form-error" style={{ marginTop: 8 }}>{point.precisionNote}</p>}
    </div>
  );
}

export default function ChartResult({ chart }: { chart: NatalChartResult }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <ZodiacRow label="Sun" point={chart.sun} />
      <ZodiacRow label="Moon" point={chart.moon} />
      <ZodiacRow label="Ascendant" point={chart.ascendant} />
      <ZodiacRow label="Midheaven" point={chart.midheaven} />
      {chart.caveats.map((caveat) => <p key={caveat} className="form-error">{caveat}</p>)}
      {chart.planetsNote && <p className="form-note">{chart.planetsNote}</p>}
      {chart.planets && (
        <>
          {!chart.houses && (
            <p className="form-note" style={{ marginBottom: 8 }}>
              Without an Ascendant, 0° Aries is on the left and houses are not drawn.
            </p>
          )}
          <ChartWheel chart={chart} />
          <ChartTables chart={chart} />
        </>
      )}
    </div>
  );
}
