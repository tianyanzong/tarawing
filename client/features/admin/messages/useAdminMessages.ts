'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { refusalText } from '@/features/admin/useMembershipSettings';
import type { AdminMessage, AdminMessages } from '@/lib/types';

/** What was sent to customers, and how many a message to everybody would reach. */
export function useAdminMessages() {
  const [view, setView] = useState<AdminMessages | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<AdminMessages>('/api/admin/messages', true)
      .then(setView)
      .catch((e) => setError(refusalText(e, 'Could not load the messages.')));
  }, []);

  /** A repeated click brings the message that is already in the list. */
  const add = (sent: AdminMessage) => setView((before) => before && {
    ...before, messages: [sent, ...before.messages.filter(({ id }) => id !== sent.id)],
  });

  async function withdraw(id: string) {
    setBusy(true);
    setError(null);
    try {
      const withdrawn = await api.del<AdminMessage>(`/api/admin/messages/${id}`, true);
      setView((before) => before && {
        ...before, messages: before.messages.map((message) => (message.id === id ? withdrawn : message)),
      });
    } catch (e) {
      setError(refusalText(e, 'Could not withdraw the message.'));
    } finally {
      setBusy(false);
    }
  }

  return { view, error, busy, add, withdraw };
}
