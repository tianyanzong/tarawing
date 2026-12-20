'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { MembershipAdminView, MembershipSettings } from '@/lib/types';

/** The server's reason for a refusal, with each rule that was broken. */
export function refusalText(e: unknown, fallback: string) {
  if (!(e instanceof ApiError)) return fallback;
  const details = Array.isArray(e.details) ? (e.details as { path?: string; message?: string }[]) : [];
  const reasons = details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).filter(Boolean);
  return reasons.length ? `${e.message} ${reasons.join('; ')}` : e.message;
}

/** Loads the membership prices and discounts and saves them as a whole. */
export function useMembershipSettings() {
  const [view, setView] = useState<MembershipAdminView | null>(null);
  const [draft, setDraft] = useState<MembershipSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<MembershipAdminView>('/api/admin/membership', true)
      .then((loaded) => { setView(loaded); setDraft(loaded.settings); })
      .catch((e) => setError(refusalText(e, 'Could not load the membership settings.')));
  }, []);

  function change(update: (current: MembershipSettings) => MembershipSettings) {
    setSaved(false);
    setDraft((current) => (current ? update(current) : current));
  }

  async function save() {
    if (!draft) return;
    setSaving(true); setError(null); setSaved(false);
    try {
      const next = await api.put<MembershipAdminView>('/api/admin/membership', draft, true);
      setView(next); setDraft(next.settings); setSaved(true);
    } catch (e) {
      setError(refusalText(e, 'Could not save the membership settings.'));
    } finally {
      setSaving(false);
    }
  }

  return { view, draft, error, saved, saving, change, save };
}
