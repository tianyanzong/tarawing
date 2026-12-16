import type { Consultation } from '@/lib/types';

export default function QuestionList({ rows }: { rows: Consultation[] }) {
  return (
    <ul className="question-list">
      {rows.map((row) => (
        <li key={row.id} className="panel">
          <div className="question-list__head">
            <time dateTime={row.createdAt} className="form-note">{new Date(row.createdAt).toLocaleDateString()}</time>
            <span className={`tag ${row.adminReply ? 'tag--gold' : ''}`}>{row.adminReply ? 'Answered' : 'Waiting for a reply'}</span>
          </div>
          <p className="pre-line">{row.question}</p>
          {row.adminReply && <p className="pre-line question-list__reply">{row.adminReply}</p>}
        </li>
      ))}
    </ul>
  );
}
