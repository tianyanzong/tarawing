'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { StripeSettingsView } from '@/lib/types';
import { refusalText } from './useMembershipSettings';

interface StripeDraft {
  enabled: boolean;
  mode: 'test' | 'live';
  secretKey: string;
  webhookSecret: string;
  /** As typed: one address a line, or with commas. */
  testEmails: string;
}

/** Loads Stripe's switch and says whether keys are set. A typed key is sent once and never shown again. */
export function useStripeSettings() {
  const [view, setView] = useState<StripeSettingsView | null>(null);
  const [draft, setDraft] = useState<StripeDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'check' | null>(null);

  const adopt = (next: StripeSettingsView) => {
    setView(next);
    setDraft({ enabled: next.enabled, mode: next.mode, secretKey: '', webhookSecret: '', testEmails: (next.testEmails ?? []).join('\n') });
  };

  useEffect(() => {
    api.get<StripeSettingsView>('/api/admin/stripe', true)
      .then(adopt)
      .catch((e) => setError(refusalText(e, 'Could not load the Stripe settings.')));
  }, []);

  const change = (update: Partial<StripeDraft>) => {
    setNotice(null);
    setDraft((current) => (current ? { ...current, ...update } : current));
  };

  async function save() {
    if (!draft) return;
    setBusy('save'); setError(null); setNotice(null);
    try {
      const body = {
        enabled: draft.enabled,
        mode: draft.mode,
        testEmails: draft.testEmails.split(/[\s,;]+/).filter(Boolean),
        secretKey: draft.secretKey.trim() || undefined,
        webhookSecret: draft.webhookSecret.trim() || undefined,
      };
      adopt(await api.put<StripeSettingsView>('/api/admin/stripe', body, true));
      setNotice('Saved.');
    } catch (e) {
      setError(refusalText(e, 'Could not save the Stripe settings.'));
    } finally {
      setBusy(null);
    }
  }

  /** A read-only call to Stripe with the saved key. */
  async function check() {
    setBusy('check'); setError(null); setNotice(null);
    try {
      await api.post('/api/admin/stripe/check', undefined, true);
      setNotice('Stripe answered: the saved key works.');
    } catch (e) {
      setError(refusalText(e, 'Stripe could not be reached with the saved key.'));
    } finally {
      setBusy(null);
    }
  }

  return { view, draft, error, notice, busy, change, save, check };
}
