'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { downloadFile, ApiError } from '@/lib/api';
import { useUserAuth } from '@/lib/auth';
import type { ReadingSummary } from '@/lib/types';
import AccountSettings from '@/features/account/AccountSettings';
import AccountData from '@/features/account/AccountData';
import SignOutEverywhere from '@/features/account/SignOutEverywhere';
import Notices from '@/features/account/Notices';
import DailyCardPanel from '@/features/daily/DailyCardPanel';
import ReadingSearchForm from '@/features/account/ReadingSearchForm';
import { useReadingList } from '@/features/account/useReadingList';
import { useDeleteReading } from '@/features/account/useDeleteReading';
import QuestionList from '@/features/consult/QuestionList';
import OrderList from '@/features/orders/OrderList';
import MembershipBadge from '@/features/membership/MembershipBadge';
import { useConsultations } from '@/features/consult/useConsultations';
import { readingStatusLabel, typeLabel } from '@/lib/labels';

const STATUS_CLASS: Record<string, string> = {
  detail_unpaid: 'tag--sky',
  detail_tobepaid: 'tag--gold',
  detail_paid: 'tag--gold',
  detail_unlocked: 'tag--gold',
};

export default function DashboardPage() {
  const { status, error: authError, refresh, signOut } = useUserAuth();
  const [tab, setTab] = useState<'readings' | 'questions' | 'orders' | 'account'>('readings');
  const questions = useConsultations(status === 'authenticated');
  const list = useReadingList();
  const { readings } = list;
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const deletion = useDeleteReading(list.remove);

  useEffect(() => {
    if (status === 'authenticated') {
      list.reload();
    } else if (status === 'anonymous') {
      list.clear();
    }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function downloadReport(reading: ReadingSummary, tier: 'detail' | 'deep_insights') {
    const key = `${reading.id}-${tier}`;
    setDownloading(key);
    setError(null);
    try {
      const query = tier === 'deep_insights' ? '?tier=deep_insights' : '';
      const filename = `${reading.type.replaceAll('_', '-')}-${tier === 'deep_insights' ? 'deep-insights' : 'detailed'}.pdf`;
      await downloadFile(`/api/readings/${reading.id}/export-pdf${query}`, filename);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not download the report.');
    } finally {
      setDownloading(null);
    }
  }

  if (status === 'loading') {
    return <div className="container page-top"><p className="form-note">Checking your session...</p></div>;
  }

  const signInProblem = {
    anonymous: 'Please sign in to view your dashboard.',
    error: authError || 'Could not verify your session.',
    authenticated: null,
  }[status];
  const problem = signInProblem || error || list.error;
  if (problem && !readings) {
    return (
      <div className="container container--narrow page-body--roomy">
        <p className="form-error">{problem}</p>
        {status === 'error'
          ? <button className="btn btn-ghost" onClick={() => refresh()}>Try again</button>
          : <Link href="/login" className="btn btn-primary">Sign in</Link>}
      </div>
    );
  }

  return (
    <div className="container page-body">
      <header className="workspace-header">
        <div>
          <p className="workspace-header__eyebrow">Your workspace</p>
          <h1>Your dashboard</h1>
        </div>
      </header>

      <MembershipBadge />

      <div className="row mb-28">
        <button className={`tab-btn ${tab === 'readings' ? 'is-active' : ''}`} onClick={() => setTab('readings')}>Readings</button>
        {!!questions.rows?.length && (
          <button className={`tab-btn ${tab === 'questions' ? 'is-active' : ''}`} onClick={() => setTab('questions')}>Questions</button>
        )}
        <button className={`tab-btn ${tab === 'orders' ? 'is-active' : ''}`} onClick={() => setTab('orders')}>Orders</button>
        <button className={`tab-btn ${tab === 'account' ? 'is-active' : ''}`} onClick={() => setTab('account')}>Account settings</button>
      </div>

      {tab === 'questions' && questions.rows && (
        <>
          <Notices />
          <QuestionList rows={questions.rows} />
        </>
      )}

      {tab === 'readings' && (
        <>
          <p className="form-note mb-20">
            Open any reading for its free simple and detailed reports and, if you want it, order a Deep Insights report.
          </p>
          <Notices />
          <DailyCardPanel onDrawn={list.reload} />
          {(list.searching || !!readings?.length) && (
            <ReadingSearchForm searching={list.searching} loading={list.loading} onSearch={list.find} />
          )}
          {problem && <p className="form-error">{problem}</p>}
          {deletion.error && <p className="form-error">{deletion.error}</p>}
          <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Type</th><th>Question</th><th>Status</th><th>Drawn</th><th></th></tr>
            </thead>
            <tbody>
              {readings?.map((r) => (
                <tr key={r.id}>
                  <td>{typeLabel(r.type)}</td>
                  <td>
                    {r.question || '—'}
                    {r.foundInNote && <div className="form-note">Found in your note</div>}
                    {r.foundInReport && <div className="form-note">Found in your report</div>}
                  </td>
                  <td>
                    <span className={`tag ${STATUS_CLASS[r.status] || ''}`}>{readingStatusLabel(r.status)}</span>
                    {r.detailedReportReady && <span className="tag tag--sky tag--after">detail ready</span>}
                    {r.deepInsightsReady && <span className="tag tag--gold tag--after">deep insights ready</span>}
                  </td>
                  <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                  <td>
                    <div className="table-actions">
                      <Link href={`/readings/${r.id}`} className="btn btn-ghost btn-compact">View</Link>
                      {r.detailedReportReady && (
                        <button
                          className="btn btn-ghost btn-compact"
                          onClick={() => downloadReport(r, 'detail')}
                          disabled={downloading === `${r.id}-detail`}
                        >
                          {downloading === `${r.id}-detail` ? 'Downloading...' : 'Download detail PDF'}
                        </button>
                      )}
                      {r.deepInsightsReady && (
                        <button
                          className="btn btn-ghost btn-compact"
                          onClick={() => downloadReport(r, 'deep_insights')}
                          disabled={downloading === `${r.id}-deep_insights`}
                        >
                          {downloading === `${r.id}-deep_insights` ? 'Downloading...' : 'Download Deep Insights PDF'}
                        </button>
                      )}
                      <button
                        className="btn btn-ghost btn-compact"
                        onClick={() => deletion.remove(r.id)}
                        disabled={deletion.deleting === r.id}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {readings && readings.length === 0 && (
                <tr><td colSpan={5} className="form-note">{list.searching ? 'No readings match this search.' : 'No readings yet — go draw one.'}</td></tr>
              )}
            </tbody>
          </table>
          </div>
          {list.more && (
            <button className="btn btn-ghost mt-16" onClick={list.more} disabled={list.loading}>
              {list.loading ? 'Loading…' : 'Load more readings'}
            </button>
          )}
        </>
      )}

      {tab === 'orders' && <OrderList />}

      {tab === 'account' && <><AccountSettings /><SignOutEverywhere who="user" onDone={signOut} /><AccountData /></>}
    </div>
  );
}
