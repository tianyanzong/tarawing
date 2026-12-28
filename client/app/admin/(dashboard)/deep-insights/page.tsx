'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { typeLabel } from '@/lib/labels';
import type { DeepInsightsQueueItem } from '@/lib/types';

function Due({ row }: { row: DeepInsightsQueueItem }) {
  if (row.refundRequested) return <span className="tag">Refund requested</span>;
  if (!row.dueAt) return '—';
  return (
    <>
      {new Date(row.dueAt).toLocaleString()}
      {row.dueStatus === 'overdue' && <span className="tag tag--error tag--after">Overdue</span>}
      {row.dueStatus === 'soon' && <span className="tag tag--gold tag--after">Due soon</span>}
    </>
  );
}

export default function DeepInsightsQueuePage() {
  const [rows, setRows] = useState<DeepInsightsQueueItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<DeepInsightsQueueItem[]>('/api/admin/deep-insights-queue', true)
      .then(setRows)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the queue.'));
  }, []);

  return (
    <div>
      <h1 className="page-title mb-10">Deep Insights Queue</h1>
      <p className="form-note mb-20">
        Paid Deep Insights orders still owed something: drafts waiting for review,
        reports to be written and follow-up questions to answer. A report is promised
        within three days of payment, an answer within three days of the question.
      </p>
      {error && <p className="form-error">{error}</p>}
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr><th>Type</th><th>User</th><th>Stage</th><th>Question</th><th>Paid</th><th>Due</th><th></th></tr></thead>
          <tbody>
            {rows?.map((r) => (
              <tr key={r.orderId}>
                <td>{typeLabel(r.type)}</td>
                <td>{r.userEmail || '-'}</td>
                <td><span className={`tag ${r.hasDraft ? 'tag--gold' : ''}`}>{r.followUp ? (r.hasDraft ? 'Follow-up draft' : 'Follow-up to answer') : (r.hasDraft ? 'Draft to review' : 'To write')}</span></td>
                <td>{r.question || '—'}</td>
                <td>{r.paidAt ? new Date(r.paidAt).toLocaleString() : '—'}</td>
                <td><Due row={r} /></td>
                <td><Link href={`/admin/readings?id=${r.readingId}`} className="btn btn-ghost">Open in Readings</Link></td>
              </tr>
            ))}
            {rows && rows.length === 0 && <tr><td colSpan={7} className="form-note">Nothing pending - the queue is empty.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
