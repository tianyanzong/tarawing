import type { DeepInsightsState } from '@/lib/types';
import ReportText from './ReportText';

interface Props {
  deep: DeepInsightsState;
  text: string;
  busy: boolean;
  onChange: (text: string) => void;
  onSend: () => void;
}

/** The one question that comes with a published report, then its answer. */
export default function FollowUp({ deep, text, busy, onChange, onSend }: Props) {
  const asked = deep.followUp;
  if (asked) {
    return (
      <div className="panel follow-up">
        <h3 className="heading-tarot">Your follow-up question</h3>
        <p className="follow-up__question pre-line">{asked.question}</p>
        {asked.answer
          ? <ReportText text={asked.answer} />
          : (
            <p className="form-note">
              Your answer is being prepared and checked before it appears here. {asked.late
                ? 'It is taking longer than the three days we promised. We are sorry, and we are still working on it.'
                : 'It is ready within three days of your question.'}
            </p>
          )}
      </div>
    );
  }
  if (!deep.canAskFollowUp) return null;
  return (
    <form className="panel follow-up" onSubmit={(e) => { e.preventDefault(); onSend(); }}>
      <div className="form-field">
        <label htmlFor="follow-up-question">Ask one follow-up question</label>
        <textarea id="follow-up-question" rows={3} maxLength={500} value={text} onChange={(e) => onChange(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary btn-compact" disabled={busy || !text.trim()}>
        {busy ? 'Sending…' : 'Send question'}
      </button>
      <p className="form-note">One question comes with your report, so take your time. The answer is ready within three days.</p>
    </form>
  );
}
