'use client';

import type { EmailTemplate, EmailTemplateKind, TemplateStatus } from '@/lib/types';
import { newId, type SettingsPanelProps } from '../shared';
import { anyEnabled, withTemplateChange } from './shared';

const EMAIL_KIND_LABEL: Record<EmailTemplateKind, string> = {
  email_verification: 'Email verification',
  password_reset: 'Password recovery',
  report_ready: 'Report ready',
  membership_reminder: 'Membership ending soon',
  trial_reminder: 'Trial ending soon',
  membership_ended: 'Membership ended',
  trial_ended: 'Trial ended',
};

/** The texts of the emails the site sends by itself. */
export default function EmailTemplates({ settings, onChange, isSuper }: SettingsPanelProps & { isSuper: boolean }) {
  const updateEmailTemplate = (index: number, patch: Partial<EmailTemplate>) => onChange({
    ...settings, emailTemplates: withTemplateChange(settings.emailTemplates, index, patch),
  });

  function addEmailTemplate() {
    const createdAt = new Date().toISOString();
    onChange({
      ...settings,
      emailTemplates: [{
        id: newId('eml'),
        name: 'New email template',
        kind: 'email_verification',
        status: 'disabled',
        subject: 'Verify your {{site_name}} email',
        body: 'Verify your email within {{expires_minutes}} minutes:\n{{action_url}}',
        createdAt,
        updatedAt: createdAt,
      }, ...settings.emailTemplates],
    });
  }

  return (
    <>
      <div className="settings-section-heading">
        <div>
          <h2 className="panel-title mb-6">Email templates</h2>
          <p className="form-note">
            Only one template per email event can be enabled. Enabling a template disables the previous active one.
          </p>
          {!isSuper && <p className="form-note">Only a super admin can change the email templates.</p>}
        </div>
        <button className="btn btn-ghost" disabled={!isSuper} onClick={addEmailTemplate}>Add email template</button>
      </div>
      <p className="form-note template-help">
        Placeholders: {'{{site_name}}'}, {'{{email}}'}, {'{{action_url}}'}, {'{{expires_minutes}}'},
        {' '}{'{{reading_type}}'}, {'{{question}}'}, {'{{report_label}}'}, {'{{workspace_url}}'},
        {' '}{'{{name}}'}, {'{{level}}'}, {'{{ends_on}}'}, {'{{plan_summary}}'}, {'{{membership_url}}'}
      </p>
      {!anyEnabled(settings.emailTemplates) && <p className="form-note">Using built-in defaults for all system emails.</p>}

      <fieldset className="settings-fieldset settings-list" disabled={!isSuper}>
        {settings.emailTemplates.map((template, index) => (
          <div className="settings-list-item" key={template.id}>
            <div className="settings-item-heading">
              <strong>{template.name || `Email template ${index + 1}`}</strong>
              <div className="settings-item-actions">
                <span className={`tag ${template.status === 'enabled' ? 'tag--gold' : ''}`}>{template.status}</span>
                <button
                  className="btn btn-ghost btn-compact"
                  disabled={template.status === 'enabled'}
                  title={template.status === 'enabled' ? 'Enable another template for this event before deleting this one.' : undefined}
                  onClick={() => onChange({
                    ...settings,
                    emailTemplates: settings.emailTemplates.filter((_, currentIndex) => currentIndex !== index),
                  })}
                >
                  Delete
                </button>
              </div>
            </div>
            <div className="settings-grid">
              <div className="form-field">
                <label htmlFor={`${template.id}-name`}>Template name</label>
                <input
                  id={`${template.id}-name`}
                  value={template.name}
                  onChange={(event) => updateEmailTemplate(index, { name: event.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${template.id}-kind`}>Email type</label>
                <select
                  id={`${template.id}-kind`}
                  value={template.kind}
                  onChange={(event) => updateEmailTemplate(index, { kind: event.target.value as EmailTemplateKind })}
                >
                  {Object.entries(EMAIL_KIND_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor={`${template.id}-status`}>Status</label>
                <select
                  id={`${template.id}-status`}
                  value={template.status}
                  onChange={(event) => updateEmailTemplate(index, { status: event.target.value as TemplateStatus })}
                >
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
              <div className="form-field settings-grid-wide">
                <label htmlFor={`${template.id}-subject`}>Subject</label>
                <input
                  id={`${template.id}-subject`}
                  value={template.subject}
                  onChange={(event) => updateEmailTemplate(index, { subject: event.target.value })}
                />
              </div>
              <div className="form-field settings-grid-wide">
                <label htmlFor={`${template.id}-body`}>Message</label>
                <textarea
                  id={`${template.id}-body`}
                  rows={8}
                  value={template.body}
                  onChange={(event) => updateEmailTemplate(index, { body: event.target.value })}
                />
              </div>
            </div>
          </div>
        ))}
        {settings.emailTemplates.length === 0 && (
          <p className="form-note">No custom email templates configured.</p>
        )}
      </fieldset>
    </>
  );
}
