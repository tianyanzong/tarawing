'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { SiteSettings } from '@/lib/types';

/** The parts of the settings that differ from what was loaded. */
function changedSections(loaded: SiteSettings, edited: SiteSettings): Partial<SiteSettings> {
  return Object.fromEntries(Object.entries(edited).filter(
    ([key, value]) => JSON.stringify(value) !== JSON.stringify(loaded[key as keyof SiteSettings]),
  ));
}

/** Loads the site settings, keeps the edits, and saves the parts that changed. */
export function useSiteSettings() {
  // As the server last sent them: only what differs is saved.
  const [loaded, setLoaded] = useState<SiteSettings | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Asked for only when the server says this change needs it.
  const [passwordNeeded, setPasswordNeeded] = useState(false);
  const [password, setPassword] = useState('');

  useEffect(() => {
    api.get<SiteSettings>('/api/admin/settings', true)
      .then((current) => { setLoaded(current); setSettings(current); })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load settings.'));
  }, []);

  async function save() {
    if (!settings || !loaded) return false;
    setError(null);
    try {
      const result = await api.put<{ settings: SiteSettings }>(
        '/api/admin/settings',
        { version: loaded.version, ...changedSections(loaded, settings), ...(password ? { currentPassword: password } : {}) },
        true,
      );
      setLoaded(result.settings);
      setSettings(result.settings);
      setPasswordNeeded(false);
      setPassword('');
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      return true;
    } catch (e) {
      if (e instanceof ApiError && (e.details as { code?: string } | undefined)?.code === 'PASSWORD_REQUIRED') setPasswordNeeded(true);
      setError(e instanceof ApiError ? e.message : 'Could not save settings.');
      return false;
    }
  }

  return {
    settings, setSettings, save, saved, error, passwordNeeded, password, setPassword,
  };
}
