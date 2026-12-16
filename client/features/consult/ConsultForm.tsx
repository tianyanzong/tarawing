'use client';

import { useState } from 'react';
import Link from 'next/link';
import QuestionList from './QuestionList';
import { useConsultations } from './useConsultations';
import SessionForm from '@/features/readings/SessionForm';
import { api, ApiError } from '@/lib/api';
import { useUserAuth } from '@/lib/auth';
import { useConsultationsOpen } from '@/lib/useSiteFeatures';
import { useDraft } from '@/state/sessionStore';

export default function ConsultForm() {
  const open = useConsultationsOpen();
  const { status } = useUserAuth();
  const signedIn = status === 'authenticated';
  const { rows, error: listError, reload } = useConsultations(signedIn);
  const [{ question }, setDraft] = useDraft('consult');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!question.trim()) { setError('Write the question you want to ask.'); return; }
    setSending(true); setError(null); setSent(false);
    try {
      await api.post('/api/consultations', { question: question.trim() });
      setDraft({ question: '' });
      setSent(true);
      await reload();
    } catch (e) {
      // A question that asks for help comes back with where to find it.
      setError(e instanceof ApiError ? e.message : 'Your question could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  }

  if (open === null || status === 'loading') return <p className="form-note">Loading…</p>;

  return (
    <>
      {!open && <p className="form-note">Consultations are not open at the moment.</p>}
      {open && !signedIn && (
        <p className="form-note"><Link href="/login">Sign in</Link> to ask a question and read the reply.</p>
      )}
      {open && signedIn && (
        <SessionForm>
          <p className="form-note" style={{ marginBottom: 20 }}>
            Ask one question, free of charge. The reply appears here and in your dashboard.
          </p>
          <div className="form-field">
            <label htmlFor="consult-question">Your question</label>
            <textarea id="consult-question" rows={4} maxLength={1000} value={question}
              onChange={(e) => setDraft({ question: e.target.value })} />
          </div>
          <button className="btn btn-primary" onClick={send} disabled={sending}>
            {sending ? 'Sending…' : 'Send question'}
          </button>
          {sent && <p className="form-note" role="status">Your question has been sent.</p>}
          {error && <p className="form-error pre-line" role="alert">{error}</p>}
        </SessionForm>
      )}
      {listError && <p className="form-error">{listError}</p>}
      {!!rows?.length && <QuestionList rows={rows} />}
    </>
  );
}
