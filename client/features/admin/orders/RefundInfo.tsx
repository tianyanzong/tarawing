import type { Order, RefundHint } from '@/lib/types';

const RULE: Record<RefundHint['status'], { text: string; tag: string }> = {
  yes: { text: 'Fits refund rule', tag: 'tag--sky' },
  no: { text: 'Outside refund rule', tag: 'tag--error' },
  check: { text: 'Check by hand', tag: '' },
};

function Rule({ status, reason }: RefundHint) {
  return (
    <div className="form-note" data-refund-hint={status}>
      <span className={`tag ${RULE[status].tag}`}>{RULE[status].text}</span> {reason}
    </div>
  );
}

/** What an admin weighs before refunding: the customer's request, and the rule as it was when they asked. */
export default function RefundInfo({ order }: { order: Order }) {
  const request = order.refundRequest;
  if (request?.status === 'open') {
    return (
      <>
        <div className="form-note">
          <span className="tag tag--gold">Refund requested</span> {new Date(request.createdAt).toLocaleString()}
        </div>
        {request.reason && <p className="form-note pre-line">{request.reason}</p>}
        <Rule status={request.hintStatus} reason={request.hintReason ?? ''} />
      </>
    );
  }
  return (
    <>
      {request?.status === 'declined' && <div className="form-note pre-line">Refund declined: {request.reply}</div>}
      {order.refundHint && <Rule {...order.refundHint} />}
    </>
  );
}
