import { memo } from 'react';
import type { YearResult as Year, YearEvent } from '@/lib/types';
import ChartWheel from './ChartWheel';
import { planetGlyph } from './glyphs';
import JumpToReport from '@/features/report/JumpToReport';

const monthLabel = (key: string) => new Date(`${key}-01T00:00:00Z`)
  .toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function describe(event: YearEvent) {
  if (event.type === 'house') return `${event.body} enters your house ${event.house}`;
  return `${event.body} ${event.type} your ${event.point}`;
}

function byMonth(events: YearEvent[]) {
  const months = new Map<string, YearEvent[]>();
  for (const event of events) {
    const key = event.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), event]);
  }
  return [...months];
}

function YearResult({ result }: { result: Year }) {
  return (
    <div className="mb-20">
      <JumpToReport />
      {result.caveats.map((caveat) => <p key={caveat} className="form-error">{caveat}</p>)}
      <ChartWheel chart={result.natal} />
      <div className="chart-tables">
        {byMonth(result.events).map(([month, events]) => (
          <div key={month}>
            <table className="data-table">
              <caption>{monthLabel(month)}</caption>
              <thead><tr><th>Day</th><th>Contact</th></tr></thead>
              <tbody>
                {events.map((event) => (
                  <tr key={`${event.date}-${event.body}-${event.type}-${event.point ?? event.house}`}>
                    <td>{Number(event.date.slice(8))}</td>
                    <td>
                      <span aria-hidden="true">{planetGlyph(event.body)} </span>{describe(event)}
                      {event.retrograde && <> <span className="tag">retrograde</span></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

// The form above it changes with every key pressed; drawing the chart again each time is felt on a phone.
export default memo(YearResult);
