import Link from 'next/link';
import { money } from '@/lib/labels';
import type { DetailPreview, ReadingView } from '@/lib/types';
import ReportText from './ReportText';

/** How long a new account reads detailed reports for free, from the admin's setting; nothing when it does not. */
function freeDaysNote(days: number | undefined) {
  if (!days) return '';
  return ` (free for your first ${days === 1 ? 'day' : `${days} days`})`;
}

/** What somebody who is not signed in is told below the free report: why to sign in, and a first look at the next one. */
export default function VisitorOffer({ view, personal, preview }: { view: ReadingView; personal: boolean; preview: DetailPreview | null }) {
  return (
    <>
      <div className="panel">
        <p className="form-note">
          <Link href="/login" className="accent">Sign in</Link>{personal ? ' to book this reading' : ` to save this report and read the whole detailed report${freeDaysNote(view.pricing?.detailFreeDays)}`}
          {view.pricing ? `. ${personal ? 'It' : 'A personal Deep Insights report'} is ${money(view.pricing.deepInsightsCents)}` : ''}.
        </p>
      </div>

      {preview && !personal && (
        <div className="panel mt-20">
          <h3 className="heading-tarot card-title">Detailed Report: preview</h3>
          <ReportText doc={preview.previewDoc} text={preview.preview} />
          {preview.hiddenSections > 0 && (
            <p className="form-note mt-12">
              {preview.hiddenSections} more {preview.hiddenSections === 1 ? 'section is' : 'sections are'} in the full report.{' '}
              <Link href="/login" className="accent">Sign in or register</Link> to read it.
            </p>
          )}
        </div>
      )}
    </>
  );
}
