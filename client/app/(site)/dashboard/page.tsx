'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useUserAuth } from '@/lib/auth';
import AccountSettings from '@/features/account/AccountSettings';
import AccountData from '@/features/account/AccountData';
import DeviceList from '@/features/account/DeviceList';
import SignOutEverywhere from '@/features/account/SignOutEverywhere';
import Notices from '@/features/account/Notices';
import DailyCardPanel from '@/features/daily/DailyCardPanel';
import ReadingSearchForm from '@/features/account/ReadingSearchForm';
import ReadingTable from '@/features/account/ReadingTable';
import { useReadingList } from '@/features/account/useReadingList';
import { useDeleteReading } from '@/features/account/useDeleteReading';
import { useReportDownload } from '@/features/account/useReportDownload';
import QuestionList from '@/features/consult/QuestionList';
import CouponsPanel from '@/features/coupons/CouponsPanel';
import OrderList from '@/features/orders/OrderList';
import MembershipBadge from '@/features/membership/MembershipBadge';
import { useConsultations } from '@/features/consult/useConsultations';

export default function DashboardPage() {
  const { status, error: authError, refresh, signOut } = useUserAuth();
  const [tab, setTab] = useState<'readings' | 'questions' | 'orders' | 'coupons' | 'account'>(
    // Emails about a coupon link to its tab.
    () => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'coupons' ? 'coupons' : 'readings'),
  );
  const questions = useConsultations(status === 'authenticated');
  const list = useReadingList();
  const { readings } = list;
  const download = useReportDownload();
  const deletion = useDeleteReading(list.remove);

  useEffect(() => {
    if (status === 'authenticated') {
      list.reload();
    } else if (status === 'anonymous') {
      list.clear();
    }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === 'loading') {
    return <div className="container page-top"><p className="form-note">Checking your session...</p></div>;
  }

  const signInProblem = {
    anonymous: 'Please sign in to view your dashboard.',
    error: authError || 'Could not verify your session.',
    authenticated: null,
  }[status];
  const problem = signInProblem || download.error || list.error;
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

      <div className="row row--wrap mb-28">
        <button className={`tab-btn ${tab === 'readings' ? 'is-active' : ''}`} onClick={() => setTab('readings')}>Readings</button>
        {!!questions.rows?.length && (
          <button className={`tab-btn ${tab === 'questions' ? 'is-active' : ''}`} onClick={() => setTab('questions')}>Questions</button>
        )}
        <button className={`tab-btn ${tab === 'orders' ? 'is-active' : ''}`} onClick={() => setTab('orders')}>Orders</button>
        <button className={`tab-btn ${tab === 'coupons' ? 'is-active' : ''}`} onClick={() => setTab('coupons')}>Coupons</button>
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
          <ReadingTable readings={readings} searching={list.searching} download={download} deletion={deletion} />
          {list.more && (
            <button className="btn btn-ghost mt-16" onClick={list.more} disabled={list.loading}>
              {list.loading ? 'Loading…' : 'Load more readings'}
            </button>
          )}
        </>
      )}

      {tab === 'orders' && <OrderList />}

      {tab === 'coupons' && <CouponsPanel />}

      {tab === 'account' && <><AccountSettings /><SignOutEverywhere who="user" onDone={signOut}><DeviceList /></SignOutEverywhere><AccountData /></>}
    </div>
  );
}
