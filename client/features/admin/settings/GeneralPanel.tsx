'use client';

import type { SettingsPanelProps } from './shared';

/** Name, contact addresses and the donation message. */
export default function GeneralPanel({ settings, onChange, isSuper }: SettingsPanelProps & { isSuper: boolean }) {
  return (
    <div className="panel settings-panel">
      <h2 className="panel-title mb-16">General</h2>
      <div className="form-field"><label htmlFor="site-site-name">Site name</label><input id="site-site-name" value={settings.siteName} onChange={(e) => onChange({ ...settings, siteName: e.target.value })} /></div>
      <div className="form-field"><label htmlFor="site-tagline">Tagline</label><input id="site-tagline" value={settings.tagline} onChange={(e) => onChange({ ...settings, tagline: e.target.value })} /></div>
      <div className="form-field"><label htmlFor="site-support-email">Support email</label><input id="site-support-email" value={settings.supportEmail} onChange={(e) => onChange({ ...settings, supportEmail: e.target.value })} /></div>
      <div className="form-field">
        <label htmlFor="admin-notify-email">Notify this address of payments and drafts (needs SMTP)</label>
        <input id="admin-notify-email" type="email" disabled={!isSuper} value={settings.adminNotifyEmail ?? ''} onChange={(e) => onChange({ ...settings, adminNotifyEmail: e.target.value.trim() })} />
        {!isSuper && <p className="form-note">Only a super admin can change this address.</p>}
      </div>
      <div className="form-field">
        <label><input type="checkbox" checked={settings.donationEnabled} onChange={(e) => onChange({ ...settings, donationEnabled: e.target.checked })} className="check-box" />Ask for a donation beside the free detailed report (donations use the payment QR codes)</label>
      </div>
      <div className="form-field"><label htmlFor="site-donation-message">Donation message</label><textarea id="site-donation-message" rows={3} value={settings.donationMessage} onChange={(e) => onChange({ ...settings, donationMessage: e.target.value })} /></div>
    </div>
  );
}
