import Link from 'next/link';

export interface Waiting {
  awaitingVerification: number;
  oldestSubmittedAt: string | null;
  awaitingReport: number;
  draftsToReview: number;
  refundRequests?: number;
  oldestRefundRequestAt?: string | null;
  consultationsToAnswer?: number;
  oldestConsultationAt?: string | null;
}

/** What needs an admin now, each linking to where it is done. */
export default function WaitingCards({ waiting }: { waiting: Waiting }) {
  const cards = [
    {
      label: 'Payments to verify', value: waiting.awaitingVerification, href: '/admin/orders',
      note: waiting.oldestSubmittedAt ? `Oldest since ${new Date(waiting.oldestSubmittedAt).toLocaleString()}` : '',
    },
    {
      label: 'Deep Insights to publish', value: waiting.awaitingReport, href: '/admin/deep-insights',
      note: waiting.draftsToReview ? `${waiting.draftsToReview} with a draft to review` : '',
    },
  ];
  if (waiting.refundRequests !== undefined) {
    cards.push({
      label: 'Refund requests', value: waiting.refundRequests, href: '/admin/orders?status=refund_requested',
      note: waiting.oldestRefundRequestAt ? `Oldest since ${new Date(waiting.oldestRefundRequestAt).toLocaleString()}` : '',
    });
  }
  if (waiting.consultationsToAnswer !== undefined) {
    cards.push({
      label: 'Consultations to answer', value: waiting.consultationsToAnswer, href: '/admin/consultations',
      note: waiting.oldestConsultationAt ? `Oldest since ${new Date(waiting.oldestConsultationAt).toLocaleString()}` : '',
    });
  }
  return (
    <section aria-label="Waiting for you" className="stat-grid">
      {cards.map((card) => (
        <Link key={card.label} href={card.href} className="panel">
          <div className="form-note">{card.label}</div>
          <div className="stat-value">{card.value}</div>
          {card.note && <div className="form-note">{card.note}</div>}
        </Link>
      ))}
    </section>
  );
}
