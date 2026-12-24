'use client';

import QuestionField from '@/features/readings/QuestionField';
import ReportFlow from '@/features/report/ReportFlow';

interface ChartFormShellProps {
  id: string;
  /** The birth details and whatever else the chart needs. */
  children: React.ReactNode;
  question: string;
  onQuestion: (question: string) => void;
  placeholder: string;
  /** Goes between the question and the button. */
  options?: React.ReactNode;
  button: string;
  busyButton: string;
  loading: boolean;
  error: string | null;
  onCast: () => void;
  readingId?: string;
  /** The chart, once there is one. */
  result: React.ReactNode;
}

/** A chart form: its fields, the question, the button, then the chart and its reports. */
export default function ChartFormShell({
  id, children, question, onQuestion, placeholder, options, button, busyButton, loading, error, onCast, readingId, result,
}: ChartFormShellProps) {
  return (
    <>
      {children}
      <QuestionField id={`${id}-question`} value={question} onChange={onQuestion} placeholder={placeholder} />
      {options}
      <button className="btn btn-primary" onClick={onCast} disabled={loading}>
        {loading ? busyButton : button}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {readingId && (
        <div style={{ marginTop: 30 }}>
          {result}
          <ReportFlow key={readingId} readingId={readingId} />
        </div>
      )}
    </>
  );
}
