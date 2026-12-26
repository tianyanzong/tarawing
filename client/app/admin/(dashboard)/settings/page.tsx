'use client';
import { useState } from 'react';
import AiPanel from '@/features/admin/settings/AiPanel';
import FeaturesPanel from '@/features/admin/settings/FeaturesPanel';
import GeneralPanel from '@/features/admin/settings/GeneralPanel';
import PaymentPanel from '@/features/admin/settings/PaymentPanel';
import PricingPanel from '@/features/admin/settings/PricingPanel';
import TemplatesPanel from '@/features/admin/settings/templates/TemplatesPanel';
import { useSiteSettings } from '@/features/admin/settings/useSiteSettings';
import { useAdminAuth } from '@/lib/auth';

const TABS = [
  { key: 'general', label: 'General' },
  { key: 'pricing', label: 'Report pricing' },
  { key: 'ai', label: 'AI mechanism' },
  { key: 'payments', label: 'Payment methods' },
  { key: 'features', label: 'Features' },
  { key: 'templates', label: 'Templates' },
] as const;

export default function AdminSettingsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('general');
  const {
    settings, setSettings, save, saved, error, passwordNeeded, password, setPassword,
  } = useSiteSettings();
  const isSuper = !!useAdminAuth().session?.isSuper;

  if (!settings) return <p className="form-note">Loading...</p>;
  const panel = { settings, onChange: setSettings };

  return (
    <div>
      <h1 className="page-title">Site settings</h1>
      {error && <p className="form-error">{error}</p>}

      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        {TABS.map(({ key, label }) => (
          <button key={key} className={`tab-btn ${tab === key ? 'is-active' : ''}`} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      {tab === 'general' && <GeneralPanel {...panel} isSuper={isSuper} />}
      {tab === 'pricing' && <PricingPanel {...panel} />}
      {tab === 'ai' && <AiPanel {...panel} isSuper={isSuper} />}
      {tab === 'payments' && <PaymentPanel {...panel} isSuper={isSuper} />}
      {tab === 'features' && <FeaturesPanel {...panel} isSuper={isSuper} onSave={save} />}
      {tab === 'templates' && <TemplatesPanel {...panel} isSuper={isSuper} />}

      {passwordNeeded && (
        <div className="form-field settings-panel">
          <label htmlFor="settings-password">Your password</label>
          <input id="settings-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="form-note">Changes to payment methods, AI providers, the email server, the email templates or the address that is notified are saved only with your password.</p>
        </div>
      )}
      <div className="settings-save-row">
        <button className="btn btn-primary" onClick={save}>Save settings</button>
        {saved && <span className="form-note">Saved.</span>}
      </div>
    </div>
  );
}
