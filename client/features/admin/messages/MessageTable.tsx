'use client';

import type { AdminMessage } from '@/lib/types';

/** What was sent, newest first, with how many have read it. */
export default function MessageTable({ messages, busy, isSuper, onWithdraw }: {
  messages: AdminMessage[];
  busy: boolean;
  /** Only a super admin takes back what went to everybody. */
  isSuper: boolean;
  onWithdraw: (id: string) => void;
}) {
  function ask({ id, title }: AdminMessage) {
    if (confirm(`Withdraw "${title}"? It disappears from under the bell of everybody who got it. This cannot be undone.`)) onWithdraw(id);
  }

  if (!messages.length) return <p className="form-note">Nothing sent yet.</p>;
  return (
    <div className="table-scroll">
      <table className="data-table data-table--cards">
        <thead><tr><th>Message</th><th>To</th><th>Sent</th><th>Read by</th><th></th></tr></thead>
        <tbody>
          {messages.map((message) => (
            <tr key={message.id}>
              <td data-label="Message">
                <strong>{message.title}</strong>
                <div className="form-note pre-line">{message.message}</div>
              </td>
              <td data-label="To">{message.audience === 'all' ? 'All customers' : message.userEmail}</td>
              <td data-label="Sent">
                {new Date(message.sentAt).toLocaleString()}
                <div className="form-note">{message.sentBy}</div>
              </td>
              <td data-label="Read by">{message.readCount} of {message.recipients}</td>
              <td>
                {message.withdrawnAt && <span className="tag">Withdrawn</span>}
                {!message.withdrawnAt && (isSuper || message.audience === 'one') && (
                  <button className="btn btn-ghost btn-compact" disabled={busy} onClick={() => ask(message)}>Withdraw</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
