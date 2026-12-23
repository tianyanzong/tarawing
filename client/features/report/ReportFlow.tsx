'use client';
import Link from 'next/link';
import { useUserAuth } from '@/lib/auth';
import { LEVEL_NAME, money } from '@/lib/labels';
import ConfirmEmail from '@/features/account/ConfirmEmail';
import DonationPrompt from './DonationPrompt';
import FollowUp from './FollowUp';
import PaymentDialog from './PaymentDialog';
import ReportText from './ReportText';
import { useReportFlow } from './useReportFlow';

export default function ReportFlow({ readingId }: { readingId: string }) {
  const { status } = useUserAuth();
  const {
    view, simpleReport: simpleReportText, simpleReportDoc, busy, error, payment, preview, paidReturn, refresh, generateSimpleReport, openDetail, exportPdf, followUp,
  } = useReportFlow(readingId);

  if (!view) {
    return error ? <p className="form-error" style={{ marginTop: 20 }}>{error}</p> : null;
  }

  const signedIn = status === 'authenticated' && !!view.pricing;
  const deep = view.deepInsights;
  const submitted = !!deep.submitted || deep.orderStatus === 'deep_insights_tobepaid';
  // A personal reading is one question answered by a person: no detailed report.
  const personal = view.type === 'personal_reading';
  const paidName = personal ? 'personal reading' : 'Deep Insights Report';

  return (
    <div id="report" className="report-anchor" style={{ marginTop: 28 }}>
      {error && !payment.session && <p className="form-error">{error}</p>}

      {!simpleReportText && busy === 'simple' && <p className="form-note">Writing your free report…</p>}
      {!simpleReportText && busy !== 'simple' && error && (
        <button className="btn btn-primary" onClick={generateSimpleReport}>Try the free report again</button>
      )}

      {simpleReportText && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <h3 className="heading-tarot" style={{ fontSize: 17, marginBottom: 10 }}>{personal ? 'Your request' : 'Simple Report'}</h3>
          <ReportText doc={simpleReportDoc} text={simpleReportText} />
        </div>
      )}

      {simpleReportText && (status === 'anonymous' || status === 'error') && (
        <div className="panel">
          <p className="form-note">
            <Link href="/login" style={{ color: 'var(--gold-bright)' }}>Sign in</Link>{personal ? ' to book this reading' : ' to save this report and read the whole detailed report (free for your first month)'}
            {view.pricing ? `. ${personal ? 'It' : 'A personal Deep Insights report'} is ${money(view.pricing.deepInsightsCents)}` : ''}.
          </p>
        </div>
      )}

      {preview && !personal && (status === 'anonymous' || status === 'error') && (
        <div className="panel" style={{ marginTop: 20 }}>
          <h3 className="heading-tarot" style={{ fontSize: 17, marginBottom: 10 }}>Detailed Report: preview</h3>
          <ReportText doc={preview.previewDoc} text={preview.preview} />
          {preview.hiddenSections > 0 && (
            <p className="form-note" style={{ marginTop: 12 }}>
              {preview.hiddenSections} more {preview.hiddenSections === 1 ? 'section is' : 'sections are'} in the full report.{' '}
              <Link href="/login" style={{ color: 'var(--gold-bright)' }}>Sign in or register</Link> to read it.
            </p>
          )}
        </div>
      )}

      {simpleReportText && signedIn && !personal && !view.detailedUnlocked && view.pricing && (
        <div style={{ marginTop: 20 }}>
          {!view.pricing.detailFree && view.pricing.detailCents !== null && view.pricing.discountPercent > 0 && (
            <p className="form-note">{LEVEL_NAME[view.pricing.level]} price for members.</p>
          )}
          {view.pricing.detailNeedsEmail && <ConfirmEmail reason="to read this report free" onCheck={refresh} />}
          {view.pricing.detailFree && view.pricing.detailFreeUntil && view.pricing.detailCents !== 0 && (
            <p className="form-note">Free for you until {new Date(view.pricing.detailFreeUntil).toLocaleDateString()}.</p>
          )}
          <button className="btn btn-primary" onClick={openDetail} disabled={busy === 'detail' || busy === 'open-payment'}>
            {busy === 'detail' || busy === 'open-payment' ? 'Opening...'
              : view.pricing.detailFree ? 'View Detailed Report (free)'
                : `Get the Detailed Report (${money(view.pricing.detailCents ?? 0)})`}
          </button>
        </div>
      )}

      {paidReturn && !view.detailedUnlocked && !deep.paid && (
        <p className="form-note" role="status" style={{ marginTop: 16 }}>
          Thank you. Your card payment is being confirmed; this page updates in a moment.
        </p>
      )}

      {view.detailedUnlocked && view.detailedReport && (
        <div className="panel" style={{ marginTop: 20, marginBottom: 20 }}>
          <div className="report-section-heading">
            <h3 className="heading-tarot" style={{ fontSize: 17 }}>Detailed Report</h3>
            <button className="btn btn-ghost btn-compact" onClick={() => exportPdf('detail')} disabled={busy === 'pdf-detail'}>
              {busy === 'pdf-detail' ? 'Exporting...' : 'Export as PDF'}
            </button>
          </div>
          {!view.detailedPaid && <DonationPrompt />}
          <ReportText doc={view.detailedReportDoc} text={view.detailedReport} />
        </div>
      )}

      {signedIn && (simpleReportText || deep.ordered) && (
        <div className="deep-insights-flow" style={{ marginTop: 20 }}>
          {deep.ready && deep.report && (
            <div className="panel" style={{ borderColor: 'var(--gold)' }}>
              <div className="report-section-heading" style={{ marginBottom: 10 }}>
                <h3 className="heading-tarot" style={{ fontSize: 17, color: 'var(--gold-bright)' }}>{personal ? "Your reader's answer" : 'Deep Insights Report'}</h3>
                <button
                  className="btn btn-ghost btn-compact"
                  onClick={() => exportPdf('deep_insights')}
                  disabled={busy === 'pdf-deep-insights'}
                >
                  {busy === 'pdf-deep-insights' ? 'Exporting...' : personal ? 'Export as PDF' : 'Export Deep Insights PDF'}
                </button>
              </div>
              <ReportText doc={deep.reportDoc} text={deep.report} />
            </div>
          )}

          {deep.ready && (
            <FollowUp deep={deep} text={followUp.text} busy={busy === 'follow-up'} onChange={followUp.change} onSend={followUp.send} />
          )}

          {deep.pending && (
            <div className="panel">
              <p className="form-note" style={{ marginBottom: 10 }}>
                Your payment has been verified. {personal ? 'A reader is writing your answer' : 'Your Deep Insights report is being prepared and checked'}
                {' '}before it appears here. Order reference: {deep.reference}.
              </p>
              <button className="btn btn-ghost" onClick={refresh}>Check again</button>
            </div>
          )}

          {submitted && (
            <div className="panel">
              <p className="form-note">
                Payment submitted for order {deep.reference}. The {paidName} is prepared once an admin has verified the payment.
              </p>
            </div>
          )}

          {deep.orderStatus === 'failed' && (
            <p className="form-error">
              We could not verify the payment for order {deep.reference}.
              {deep.reviewNote ? ` Reason: ${deep.reviewNote}.` : ''} You can submit it again.
            </p>
          )}

          {deep.orderStatus === 'refunded' && (
            <p className="form-note">Order {deep.reference} was marked as refunded.</p>
          )}

          {!deep.paid && !submitted && view.pricing && (
            <p className="form-note">Includes one follow-up question once you have read it.</p>
          )}

          {!deep.paid && !submitted && view.pricing && view.pricing.discountPercent > 0 && (
            <p className="form-note">
              {LEVEL_NAME[view.pricing.level]} price, {view.pricing.discountPercent}% off the list price of {money(view.pricing.listCents)}.
            </p>
          )}

          {!deep.paid && !submitted && view.pricing && (
            <button className="btn btn-primary" onClick={payment.open} disabled={busy === 'open-payment'}>
              {deep.orderStatus === 'failed' ? 'Submit payment again' : personal ? 'Book this reading' : 'Get Deep Insights Report'} ({view.pricing.deepInsightsCents === 0 ? 'free' : money(view.pricing.deepInsightsCents)})
            </button>
          )}
        </div>
      )}

      {payment.session && (
        <PaymentDialog
          product={payment.tier === 'detail' ? 'Detailed report' : 'Deep Insights report'}
          afterwards={payment.tier === 'detail' ? 'An admin checks the payment before your detailed report opens.' : undefined}
          amountCents={payment.session.amountCents}
          reference={payment.session.reference}
          methods={payment.methods}
          selectedMethodId={payment.selectedMethodId}
          paymentReference={payment.reference}
          busy={busy === 'complete-payment'}
          error={error || payment.card.error}
          onSelect={payment.select}
          onPaymentReference={payment.setReference}
          onClose={payment.close}
          onComplete={payment.complete}
          card={{ available: payment.card.available, busy: payment.card.busy, onPay: () => { payment.card.pay(); } }}
        />
      )}
    </div>
  );
}
