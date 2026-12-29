import { useScrollToAddress } from '@/features/site/useScrollToAddress';
import { LEVEL_NAME, money } from '@/lib/labels';
import type { ReadingView } from '@/lib/types';
import FollowUp from './FollowUp';
import ReportText from './ReportText';
import type { useReportFlow } from './useReportFlow';

type Flow = ReturnType<typeof useReportFlow>;

/** Deep Insights, or the answer to a personal reading, from the offer to the published text. */
export default function DeepInsights({ view, personal, flow }: { view: ReadingView; personal: boolean; flow: Flow }) {
  const { busy, exportPdf, followUp, payment, refresh } = flow;
  const deep = view.deepInsights;
  useScrollToAddress();
  const submitted = !!deep.submitted || deep.orderStatus === 'deep_insights_tobepaid';
  const paidName = personal ? 'personal reading' : 'Deep Insights Report';

  return (
    <div id="deep-insights" className="deep-insights-flow report-anchor mt-20">
      {deep.ready && deep.report && (
        <div className="panel panel--gold">
          <div className="report-section-heading mb-10">
            <h3 className="heading-tarot card-title accent mb-0">{personal ? "Your reader's answer" : 'Deep Insights Report'}</h3>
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
          <p className="form-note mb-10">
            Your payment has been verified. {personal ? 'A reader is writing your answer' : 'Your Deep Insights report is being prepared and checked'}
            {' '}before it appears here. {deep.late
              ? 'It is taking longer than the three days we promised. We are sorry, and we are still working on it.'
              : 'It is ready within three days of your payment being confirmed.'} Order reference: {deep.reference}.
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
        <button className="btn btn-primary" onClick={payment.buyDeepInsights} disabled={payment.opening}>
          {deep.orderStatus === 'failed' ? 'Submit payment again' : personal ? 'Book this reading' : 'Get Deep Insights Report'} ({view.pricing.deepInsightsCents === 0 ? 'free' : money(view.pricing.deepInsightsCents)})
        </button>
      )}
    </div>
  );
}
