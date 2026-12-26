'use client';
import { useUserAuth } from '@/lib/auth';
import PaymentDialog from '@/features/payment/PaymentDialog';
import type { ReadingView } from '@/lib/types';
import DeepInsights from './DeepInsights';
import { DetailedReport, DetailedReportOffer } from './DetailedReport';
import ReportText from './ReportText';
import VisitorOffer from './VisitorOffer';
import { useReportFlow } from './useReportFlow';

/** `loaded` saves asking again for a reading the page already has. */
export default function ReportFlow({ readingId, loaded }: { readingId: string; loaded?: ReadingView }) {
  const { status } = useUserAuth();
  const flow = useReportFlow(readingId, loaded);
  const {
    view, simpleReport: simpleReportText, simpleReportDoc, busy, error, payment, preview, paidReturn, refresh, generateSimpleReport, openDetail, exportPdf,
  } = flow;

  if (!view) {
    return error ? <p className="form-error mt-20">{error}</p> : null;
  }

  const signedIn = status === 'authenticated' && !!view.pricing;
  const visitor = status === 'anonymous' || status === 'error';
  const deep = view.deepInsights;
  // A personal reading is one question answered by a person: no detailed report.
  const personal = view.type === 'personal_reading';

  return (
    <div id="report" className="report-anchor mt-28">
      {(error || payment.error) && !payment.dialog && <p className="form-error">{error || payment.error}</p>}

      {!simpleReportText && busy === 'simple' && <p className="form-note">Writing your free report…</p>}
      {!simpleReportText && busy !== 'simple' && error && (
        <button className="btn btn-primary" onClick={generateSimpleReport}>Try the free report again</button>
      )}

      {simpleReportText && (
        <div className="panel mb-20">
          <h3 className="heading-tarot card-title">{personal ? 'Your request' : 'Simple Report'}</h3>
          <ReportText doc={simpleReportDoc} text={simpleReportText} />
        </div>
      )}

      {simpleReportText && visitor && <VisitorOffer view={view} personal={personal} preview={preview} />}

      {simpleReportText && signedIn && !personal && !view.detailedUnlocked && view.pricing && (
        <DetailedReportOffer
          pricing={view.pricing}
          busy={busy === 'detail' || payment.opening}
          onOpen={openDetail}
          onEmailConfirmed={refresh}
        />
      )}

      {paidReturn && !view.detailedUnlocked && !deep.paid && (
        <p className="form-note mt-16" role="status">
          Thank you. Your card payment is being confirmed; this page updates in a moment.
        </p>
      )}

      {view.detailedUnlocked && view.detailedReport && (
        <DetailedReport view={view} text={view.detailedReport} exporting={busy === 'pdf-detail'} onExport={() => exportPdf('detail')} />
      )}

      {signedIn && (simpleReportText || deep.ordered) && <DeepInsights view={view} personal={personal} flow={flow} />}

      {payment.dialog && <PaymentDialog {...payment.dialog} />}
    </div>
  );
}
