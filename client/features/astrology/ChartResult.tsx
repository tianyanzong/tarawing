import { memo } from 'react';
import type { ChartTime, NatalChartResult, ZodiacPoint } from '@/lib/types';
import ChartTables from './ChartTables';
import ChartWheel from './ChartWheel';
import JumpToReport from '@/features/report/JumpToReport';

function ZodiacRow({ label, point }: { label: string; point: ZodiacPoint | null | undefined }) {
  if (!point) return null;
  return (
    <div className="panel placement">
      <div className="placement__head">
        <span className="form-note">{label}</span>
        <span className="placement__sign">{point.sign}</span>
      </div>
      <div className="form-note">{point.degreeInSign}° into {point.sign}</div>
      {point.precisionNote && <p className="form-error mt-8">{point.precisionNote}</p>}
    </div>
  );
}

function utcLabel(minutes: number) {
  const size = Math.abs(minutes);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `UTC${minutes < 0 ? '−' : '+'}${pad(Math.floor(size / 60))}:${pad(size % 60)}`;
}

function timeSummary({ timeZone, offsetMinutes, source }: ChartTime) {
  if (source === 'manual') return `${utcLabel(offsetMinutes)}, entered by hand`;
  if (!timeZone) return 'birth time read as UTC';
  const how = source === 'birthplace' ? 'detected from the birthplace' : 'as chosen';
  return `${timeZone} (${utcLabel(offsetMinutes)}), ${how}`;
}

function ChartResult({ chart }: { chart: NatalChartResult }) {
  return (
    <div className="mb-20">
      <JumpToReport />
      <div className="placements">
        <ZodiacRow label="Sun" point={chart.sun} />
        <ZodiacRow label="Moon" point={chart.moon} />
        <ZodiacRow label="Ascendant" point={chart.ascendant} />
        <ZodiacRow label="Midheaven" point={chart.midheaven} />
      </div>
      {chart.time && <p className="form-note mb-10">Time zone: {timeSummary(chart.time)}</p>}
      {chart.caveats.map((caveat) => <p key={caveat} className="form-error">{caveat}</p>)}
      {chart.planetsNote && <p className="form-note">{chart.planetsNote}</p>}
      {chart.planets && (
        <>
          {!chart.houses && (
            <p className="form-note mb-8">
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

// The form above it changes with every key pressed; drawing the chart again each time is felt on a phone.
export default memo(ChartResult);
