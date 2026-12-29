import Link from 'next/link';
import { useScrollToAddress } from '@/features/site/useScrollToAddress';
import { money } from '@/lib/labels';
import type { Consultation } from '@/lib/types';

interface QuestionListProps {
  rows: Consultation[];
  /** Pays for a question that waits for payment. Without it, the row points to the Consult page. */
  onPay?: (row: Consultation) => void;
  busy?: boolean;
}

const SUBMITTED = 'consultation_tobepaid';

function stateOf(row: Consultation) {
  if (row.adminReply) return { text: 'Answered', gold: true };
  if (row.status !== 'awaiting_payment') return { text: 'Waiting for a reply', gold: false };
  return { text: row.orderStatus === SUBMITTED ? 'Payment being checked' : 'Waiting for payment', gold: false };
}

export default function QuestionList({ rows, onPay, busy = false }: QuestionListProps) {
  useScrollToAddress();
  return (
    <ul className="question-list">
      {rows.map((row) => {
        const state = stateOf(row);
        const unpaid = row.status === 'awaiting_payment' && row.orderStatus !== SUBMITTED;
        return (
          <li key={row.id} id={`question-${row.id}`} className="panel report-anchor">
            <div className="question-list__head">
              <time dateTime={row.createdAt} className="form-note">{new Date(row.createdAt).toLocaleDateString()}</time>
              <span className={`tag ${state.gold ? 'tag--gold' : ''}`}>{state.text}</span>
            </div>
            <p className="pre-line">{row.question}</p>
            {row.adminReply && <p className="pre-line question-list__reply">{row.adminReply}</p>}
            {unpaid && typeof row.amountCents === 'number' && (onPay
              ? <button className="btn btn-primary" disabled={busy} onClick={() => onPay(row)}>Pay {money(row.amountCents)}</button>
              : <Link href="/consult" className="btn btn-primary">Go to payment</Link>)}
          </li>
        );
      })}
    </ul>
  );
}
