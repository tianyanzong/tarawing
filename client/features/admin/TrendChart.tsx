import type { DashboardTrendDay } from '@/lib/types';

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const W = 300;
const H = 70;

interface Series {
  key: 'users' | 'paidOrders' | 'revenueCents';
  label: string;
  format: (value: number) => string;
}

const SERIES: Series[] = [
  { key: 'users', label: 'New accounts', format: String },
  { key: 'paidOrders', label: 'Paid orders', format: String },
  { key: 'revenueCents', label: 'Revenue', format: money },
];

function Bars({ days, series }: { days: DashboardTrendDay[]; series: Series }) {
  const values = days.map((day) => day[series.key]);
  const max = Math.max(...values, 1);
  const slot = W / days.length;
  const total = values.reduce((sum, value) => sum + value, 0);
  return (
    <div className="panel" data-trend={series.key}>
      <div className="form-note">{series.label}</div>
      <div className="stat-value" style={{ fontSize: 22 }}>{series.format(total)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${series.label} per day, last 30 days`} style={{ display: 'block', marginTop: 8 }}>
        <line x1="0" y1={H - 0.5} x2={W} y2={H - 0.5} stroke="var(--hairline)" strokeWidth="1" />
        {days.map((day, i) => {
          const height = (day[series.key] / max) * (H - 6);
          return (
            <rect
              key={day.day} x={i * slot + 1} y={H - 1 - height} width={Math.max(slot - 2, 1)} height={height}
              rx="1.5" fill="var(--gold)"
            >
              <title>{`${day.day}: ${series.format(day[series.key])}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="form-note" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>{days[0].day.slice(5)}</span><span>{days[days.length - 1].day.slice(5)}</span>
      </div>
    </div>
  );
}

/** The last 30 days, one bar a day, with each total above its chart. */
export default function TrendChart({ trend }: { trend: DashboardTrendDay[] }) {
  if (!trend.length) return null;
  return (
    <section aria-label="Last 30 days">
      <h2 style={{ fontSize: 19, marginBottom: 14 }}>Last 30 days</h2>
      <div className="stat-grid">
        {SERIES.map((series) => <Bars key={series.key} days={trend} series={series} />)}
      </div>
    </section>
  );
}
