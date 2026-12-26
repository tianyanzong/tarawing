import ConfirmEmail from '@/features/account/ConfirmEmail';
import { LEVEL_NAME, money } from '@/lib/labels';
import type { ReadingPricing, ReadingView } from '@/lib/types';
import DonationPrompt from './DonationPrompt';
import ReportText from './ReportText';

/** The button that opens the detailed report, free or bought, and why it costs what it does. */
export function DetailedReportOffer({ pricing, busy, onOpen, onEmailConfirmed }: {
  pricing: ReadingPricing; busy: boolean; onOpen: () => void; onEmailConfirmed: () => void;
}) {
  return (
    <div className="mt-20">
      {!pricing.detailFree && pricing.detailCents !== null && pricing.discountPercent > 0 && (
        <p className="form-note">{LEVEL_NAME[pricing.level]} price for members.</p>
      )}
      {pricing.detailNeedsEmail && <ConfirmEmail reason="to read this report free" onCheck={onEmailConfirmed} />}
      {pricing.detailFree && pricing.detailFreeUntil && pricing.detailCents !== 0 && (
        <p className="form-note">Free for you until {new Date(pricing.detailFreeUntil).toLocaleDateString()}.</p>
      )}
      <button className="btn btn-primary" onClick={onOpen} disabled={busy}>
        {busy ? 'Opening...'
          : pricing.detailFree ? 'View Detailed Report (free)'
            : `Get the Detailed Report (${money(pricing.detailCents ?? 0)})`}
      </button>
    </div>
  );
}

export function DetailedReport({ view, text, exporting, onExport }: { view: ReadingView; text: string; exporting: boolean; onExport: () => void }) {
  return (
    <div className="panel mt-20 mb-20">
      <div className="report-section-heading">
        <h3 className="heading-tarot card-title mb-0">Detailed Report</h3>
        <button className="btn btn-ghost btn-compact" onClick={onExport} disabled={exporting}>
          {exporting ? 'Exporting...' : 'Export as PDF'}
        </button>
      </div>
      {!view.detailedPaid && <DonationPrompt />}
      <ReportText doc={view.detailedReportDoc} text={text} />
    </div>
  );
}
