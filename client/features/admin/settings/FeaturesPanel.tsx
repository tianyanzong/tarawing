'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { SmtpSettings } from '@/lib/types';
import type { SettingsPanelProps } from './shared';

/** The email server, a test email, and whether sign-in needs a confirmed address. */
export default function FeaturesPanel({
  settings, onChange, isSuper, onSave,
}: SettingsPanelProps & { isSuper: boolean; onSave: () => Promise<boolean> }) {
  const [testRecipient, setTestRecipient] = useState('');
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testingSmtp, setTestingSmtp] = useState(false);

  function setSmtp(patch: Partial<SmtpSettings>) {
    onChange({ ...settings, smtp: { ...settings.smtp, ...patch } });
  }

  async function sendSmtpTest() {
    setTestError(null);
    setTestMessage(null);
    const savedSuccessfully = await onSave();
    if (!savedSuccessfully) return;
    setTestingSmtp(true);
    try {
      await api.post('/api/admin/settings/smtp/test', { to: testRecipient }, true);
      setTestMessage('SMTP test email sent.');
    } catch (e) {
      setTestError(e instanceof ApiError ? e.message : 'Could not send the test email.');
    } finally {
      setTestingSmtp(false);
    }
  }

  return (
    <div className="panel settings-panel">
      <div className="settings-section-heading">
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 6 }}>SMTP email</h2>
          <p className="form-note">Used for password recovery, verification links, and system notifications.</p>
          {!isSuper && <p className="form-note">Only a super admin can change the email server settings.</p>}
        </div>
      </div>

      <fieldset className="settings-fieldset" disabled={!isSuper}>
      <div className="form-field">
        <label>
          <input
            type="checkbox"
            checked={settings.smtp.enabled}
            onChange={(e) => setSmtp({ enabled: e.target.checked })}
            style={{ marginRight: 8 }}
          />
          Enable SMTP email
        </label>
      </div>

      <div className="settings-grid">
        <div className="form-field">
          <label htmlFor="smtp-host">SMTP host</label>
          <input id="smtp-host" value={settings.smtp.host} onChange={(e) => setSmtp({ host: e.target.value })} placeholder="smtp.example.com" />
        </div>
        <div className="form-field">
          <label htmlFor="smtp-port">SMTP port</label>
          <input id="smtp-port" type="number" min={1} max={65535} value={settings.smtp.port} onChange={(e) => setSmtp({ port: Number(e.target.value) })} />
        </div>
        <div className="form-field">
          <label htmlFor="smtp-username">SMTP username</label>
          <input id="smtp-username" value={settings.smtp.username} onChange={(e) => setSmtp({ username: e.target.value })} autoComplete="username" />
        </div>
        <div className="form-field">
          <label htmlFor="smtp-password">SMTP password</label>
          <input
            id="smtp-password"
            type="password"
            autoComplete="new-password"
            value={settings.smtp.password || ''}
            onChange={(e) => setSmtp({ password: e.target.value })}
            placeholder={settings.smtp.hasPassword ? 'Configured - enter a new password to replace it' : 'Enter SMTP password'}
          />
        </div>
        <div className="form-field">
          <label htmlFor="smtp-from-name">From name</label>
          <input id="smtp-from-name" value={settings.smtp.fromName} onChange={(e) => setSmtp({ fromName: e.target.value })} />
        </div>
        <div className="form-field">
          <label htmlFor="smtp-from-email">From email</label>
          <input id="smtp-from-email" type="email" value={settings.smtp.fromEmail} onChange={(e) => setSmtp({ fromEmail: e.target.value })} />
        </div>
        <div className="form-field">
          <label htmlFor="smtp-reply-to">Reply-to email</label>
          <input id="smtp-reply-to" type="email" value={settings.smtp.replyTo} onChange={(e) => setSmtp({ replyTo: e.target.value })} />
        </div>
        <div className="form-field">
          <label htmlFor="smtp-public-url">Public site URL</label>
          <input id="smtp-public-url" type="url" value={settings.smtp.publicSiteUrl} onChange={(e) => setSmtp({ publicSiteUrl: e.target.value })} />
        </div>
      </div>

      <label className="settings-check">
        <input type="checkbox" checked={settings.smtp.secure} onChange={(e) => setSmtp({ secure: e.target.checked })} />
        Use implicit TLS (usually port 465)
      </label>
      </fieldset>

      <div className="smtp-test-block">
        <h3 style={{ fontSize: 16, marginBottom: 10 }}>Send a test email</h3>
        <p className="form-note" style={{ marginBottom: 12 }}>Settings are saved before the test is sent.</p>
        <div className="smtp-test-row">
          <div className="form-field">
            <label htmlFor="smtp-test-recipient">Test recipient</label>
            <input id="smtp-test-recipient" type="email" value={testRecipient} onChange={(e) => setTestRecipient(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={sendSmtpTest} disabled={testingSmtp || !testRecipient}>
            {testingSmtp ? 'Sending...' : 'Send test email'}
          </button>
        </div>
        {testMessage && <p className="form-success">{testMessage}</p>}
        {testError && <p className="form-error">{testError}</p>}
      </div>

      <div className="settings-feature-block">
        <h3 style={{ fontSize: 16, marginBottom: 8 }}>User sign-in policy</h3>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={settings.requireEmailVerification}
            onChange={(e) => onChange({ ...settings, requireEmailVerification: e.target.checked })}
          />
          Require email verification before login
        </label>
        <p className="form-note">
          New users must complete email verification before they can sign in. SMTP must be enabled and complete.
        </p>
      </div>
    </div>
  );
}
