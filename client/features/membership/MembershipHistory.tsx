'use client';
import { LEVEL_NAME } from '@/lib/labels';
import type { MembershipStatus } from '@/lib/types';

const SOURCE_NAME = { purchase: 'Bought', trial: 'Free trial', admin: 'Given by us' };
const day = (iso: string) => new Date(iso).toLocaleDateString();

/** How the running membership ends, and every period the account has had. */
export default function MembershipHistory({ status }: { status: MembershipStatus }) {
  if (!status.periods.length) return null;
  return (
    <section className="panel" style={{ marginTop: 20 }}>
      <h2 style={{ fontSize: 18, marginBottom: 8 }}>Your membership</h2>
      {status.level !== 'normal' && (
        <p className="form-note" style={{ marginBottom: 12 }}>
          {status.autoRenews
            ? 'Your card subscription renews this membership automatically.'
            : 'This membership does not renew by itself. Buy the same level again to continue from the day it ends.'}
        </p>
      )}
      <div className="table-scroll">
        <table className="data-table data-table--cards">
          <thead><tr><th>Level</th><th>How</th><th>From</th><th>To</th></tr></thead>
          <tbody>
            {status.periods.map((period) => (
              <tr key={`${period.source}-${period.startsAt}-${period.level}`}>
                <td data-label="Level">
                  {LEVEL_NAME[period.level]}
                  {period.current && <span className="tag tag--sky" style={{ marginLeft: 6 }}>now</span>}
                </td>
                <td data-label="How">{SOURCE_NAME[period.source]}</td>
                <td data-label="From">{day(period.startsAt)}</td>
                <td data-label="To">{day(period.endsAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
