'use client';
import Link from 'next/link';
import { useUserAuth } from '@/lib/auth';
import PaymentDialog from './PaymentDialog';
import { useReportFlow } from './useReportFlow';

const fmt = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export default function ReportFlow({ readingId }: { readingId: string }) {
  const { status } = useUserAuth();
  const {
    view, simpleReport: simpleReportText, busy, error, payment, refresh, generateSimpleReport, exportPdf,
  } = useReportFlow(readingId);
  const openPayment = payment.open;

  if (!view) {
    return error ? <p className="form-error" style={{ marginTop: 20 }}>{error}</p> : null;
  }

  const detailedPaid = !!view.detailedPaid;
  const detailOrderStatus = view.detailPayment?.orderStatus;
  const deepOrderStatus = view.deepInsights.orderStatus;
  const deepSubmitted = !!view.deepInsights.submitted || deepOrderStatus === 'deep_insights_tobepaid';

  return (
    <div style={{ marginTop: 28 }}>
      {error && <p className="form-error">{error}</p>}

      {!simpleReportText && (
        <button className="btn btn-primary" onClick={generateSimpleReport} disabled={busy === 'simple'}>
          {busy === 'simple' ? 'Generating...' : 'Generate report'}
        </button>
      )}

      {simpleReportText && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <h3 className="heading-tarot" style={{ fontSize: 17, marginBottom: 10 }}>Simple Report</h3>
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{simpleReportText}</p>
        </div>
      )}

      {simpleReportText && (status === 'anonymous' || status === 'error') && (
        <div className="panel">
          <p className="form-note">
            <Link href="/login" style={{ color: 'var(--gold-bright)' }}>Sign in</Link> to save this report to your
            dashboard{view.pricing ? `, unlock the detailed report (${fmt(view.pricing.detailCents)}), and order a Deep Insights report (${fmt(view.pricing.deepInsightsCents)})` : ' and unlock deeper reports'}.
          </p>
        </div>
      )}

      {simpleReportText && status === 'authenticated' && view.pricing && (
        <div className="report-actions">
          {!view.detailedUnlocked && (
            <button className="btn btn-primary" onClick={() => openPayment('detail')} disabled={busy === 'open-payment'}>
              View Detailed Report ({fmt(view.pricing.detailCents)})
            </button>
          )}
          {view.detailedUnlocked && !detailedPaid && detailOrderStatus !== 'detail_tobepaid' && (
            <button className="btn btn-primary" onClick={() => openPayment('detail')} disabled={busy === 'open-payment'}>
              Pay detailed report ({fmt(view.pricing.detailCents)})
            </button>
          )}
          {detailOrderStatus === 'detail_tobepaid' && (
            <span className="report-status-note">Payment submitted. Deep Insights unlocks after admin verification.</span>
          )}
        </div>
      )}

      {view.detailedUnlocked && view.detailedReport && (
        <div className="panel" style={{ marginTop: 20, marginBottom: 20 }}>
          <div className="report-section-heading">
            <h3 className="heading-tarot" style={{ fontSize: 17 }}>Detailed Report</h3>
            <button className="btn btn-ghost btn-compact" onClick={() => exportPdf('detail')} disabled={busy === 'pdf-detail'}>
              {busy === 'pdf-detail' ? 'Exporting...' : 'Export as PDF'}
            </button>
          </div>
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{view.detailedReport}</p>
        </div>
      )}

      {view.detailedUnlocked && (
        <div className="deep-insights-flow">
          {view.deepInsights.ready && view.deepInsights.report && (
            <div className="panel" style={{ borderColor: 'var(--gold)' }}>
              <div className="report-section-heading" style={{ marginBottom: 10 }}>
                <h3 className="heading-tarot" style={{ fontSize: 17, color: 'var(--gold-bright)' }}>Deep Insights Report</h3>
                <button
                  className="btn btn-ghost btn-compact"
                  onClick={() => exportPdf('deep_insights')}
                  disabled={busy === 'pdf-deep-insights'}
                >
                  {busy === 'pdf-deep-insights' ? 'Exporting...' : 'Export Deep Insights PDF'}
                </button>
              </div>
              <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{view.deepInsights.report}</p>
            </div>
          )}

          {view.deepInsights.pending && (
            <div className="panel">
              <p className="form-note" style={{ marginBottom: 10 }}>
                Your Deep Insights payment has been verified and the report is being prepared. Check back soon.
              </p>
              <button className="btn btn-ghost" onClick={refresh}>Check again</button>
            </div>
          )}

          {deepSubmitted && (
            <div className="panel">
              <p className="form-note">
                Deep Insights payment submitted. The report will be generated only after an admin verifies the payment.
              </p>
            </div>
          )}

          {!view.deepInsights.paid && !deepSubmitted && view.pricing && (
            <button
              className="btn btn-primary"
              onClick={() => openPayment('deep_insights')}
              disabled={!detailedPaid || busy === 'open-payment'}
            >
              {view.deepInsights.ordered
                ? `Complete Deep Insights payment (${fmt(view.pricing.deepInsightsCents)})`
                : `Get Deep Insights Report (${fmt(view.pricing.deepInsightsCents)})`}
            </button>
          )}

          {!detailedPaid && (
            <p className="form-note" style={{ marginTop: 10 }}>
              Deep Insights is enabled only after the detailed-report payment has been verified.
            </p>
          )}
        </div>
      )}

      {payment.session && (
        <PaymentDialog
          tier={payment.session.tier}
          amountCents={payment.session.amountCents}
          methods={payment.methods}
          selectedMethodId={payment.selectedMethodId}
          busy={busy === 'skip' || busy === 'complete-payment'}
          error={error}
          onSelect={payment.select}
          onClose={payment.close}
          onSkip={payment.skip}
          onComplete={payment.complete}
        />
      )}
    </div>
  );
}
