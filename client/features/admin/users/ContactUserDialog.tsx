'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { AdminUser, FreeformTemplate, SiteSettings } from '@/lib/types';

/** Writes one email to one account, from a free template or by hand. */
export default function ContactUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const [templates, setTemplates] = useState<FreeformTemplate[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    api.get<SiteSettings>('/api/admin/settings', true)
      .then((settings) => setTemplates(settings.freeformTemplates))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load free templates.'));
  }, []);

  function chooseTemplate(id: string) {
    setTemplateId(id);
    const template = templates.find((item) => item.id === id);
    setSubject(template?.subject || '');
    setBody(template?.body || '');
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post(`/api/admin/users/${user.id}/contact`, { subject, body }, true);
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send the contact email.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="payment-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <div className="payment-dialog contact-dialog" role="dialog" aria-modal="true" aria-labelledby="contact-user-title">
        <div className="payment-dialog__heading">
          <div>
            <p className="workspace-header__eyebrow">Contact user</p>
            <h2 id="contact-user-title" className="level-title">{user.name}</h2>
            <p className="form-note">{user.email}</p>
          </div>
          <button className="btn btn-ghost btn-compact" onClick={() => onClose()}>Close</button>
        </div>

        {sent ? (
          <>
            <p className="form-success">Email sent to {user.email}.</p>
            <div className="payment-dialog__actions">
              <button className="btn btn-primary" onClick={() => onClose()}>Done</button>
            </div>
          </>
        ) : (
          <form onSubmit={send}>
            <div className="form-field">
              <label htmlFor="contact-template">Free template</label>
              <select
                id="contact-template"
                value={templateId}
                onChange={(event) => chooseTemplate(event.target.value)}
              >
                <option value="">Manual email</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>{template.name}</option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="contact-subject">Email subject</label>
              <input
                id="contact-subject"
                required
                maxLength={200}
                value={subject}
                onChange={(event) => {
                  setTemplateId('');
                  setSubject(event.target.value);
                }}
              />
            </div>
            <div className="form-field">
              <label htmlFor="contact-body">Message</label>
              <textarea
                id="contact-body"
                required
                rows={10}
                maxLength={20_000}
                value={body}
                onChange={(event) => {
                  setTemplateId('');
                  setBody(event.target.value);
                }}
              />
            </div>
            {error && <p className="form-error">{error}</p>}
            <div className="payment-dialog__actions">
              <button className="btn btn-ghost" type="button" onClick={() => onClose()}>Cancel</button>
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? 'Sending...' : 'Send email'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
