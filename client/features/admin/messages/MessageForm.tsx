'use client';

import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import { refusalText } from '@/features/admin/useMembershipSettings';
import { openDraw } from '@/features/readings/drawNumber';
import type { AdminMessage, MessagePage } from '@/lib/types';

interface MessageFormProps {
  /** Where it is sent: to everybody, or to one customer. */
  path: string;
  pages: MessagePage[];
  button: string;
  /** Asked before it goes out; without one it goes at once. */
  question?: string;
  onSent: (message: AdminMessage) => void;
}

/** The words of one message under the bell, and the page it opens. */
export default function MessageForm({ path, pages, button, question, onSent }: MessageFormProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [page, setPage] = useState('none');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The same words sent again after no answer keep their number, so nobody gets them twice.
  const open = useRef<ReturnType<typeof openDraw>>(undefined);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (question && !confirm(question)) return;
    const body = { title, message, page };
    open.current = openDraw(open.current, body);
    setBusy(true);
    setError(null);
    try {
      const sent = await api.post<AdminMessage>(path, { requestId: open.current.number, ...body }, true);
      open.current = undefined;
      setTitle('');
      setMessage('');
      setPage('none');
      onSent(sent);
    } catch (e) {
      setError(refusalText(e, 'Could not send the message.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send}>
      <div className="form-field">
        <label htmlFor="message-title">Title</label>
        <input id="message-title" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="form-field">
        <label htmlFor="message-words">Message</label>
        <textarea id="message-words" required rows={5} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <div className="form-field">
        <label htmlFor="message-page">Opens</label>
        <select id="message-page" value={page} onChange={(e) => setPage(e.target.value)}>
          {pages.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Sending…' : button}</button>
    </form>
  );
}
