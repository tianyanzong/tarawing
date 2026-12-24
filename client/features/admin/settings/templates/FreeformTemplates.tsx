'use client';

import type { FreeformTemplate } from '@/lib/types';
import { newId, type SettingsPanelProps } from '../shared';

/** Messages an admin sends to one customer by hand. */
export default function FreeformTemplates({ settings, onChange }: SettingsPanelProps) {
  function updateFreeformTemplate(index: number, patch: Partial<FreeformTemplate>) {
    const freeformTemplates = settings.freeformTemplates.map((template, currentIndex) => (
      currentIndex === index
        ? { ...template, ...patch, updatedAt: new Date().toISOString() }
        : template
    ));
    onChange({ ...settings, freeformTemplates });
  }

  function addFreeformTemplate() {
    const createdAt = new Date().toISOString();
    onChange({
      ...settings,
      freeformTemplates: [{
        id: newId('free'),
        name: 'New free template',
        subject: 'A message from {{site_name}}',
        body: 'Hello {{name}},\n\n',
        createdAt,
        updatedAt: createdAt,
      }, ...settings.freeformTemplates],
    });
  }

  return (
    <>
      <div className="settings-section-heading">
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 6 }}>Free templates</h2>
          <p className="form-note">
            Reusable messages for contacting individual users. Free templates are not tied to a system event.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={addFreeformTemplate}>Add free template</button>
      </div>
      <p className="form-note template-help">
        Placeholders: {'{{site_name}}'}, {'{{name}}'}, {'{{email}}'}
      </p>

      <div className="settings-list">
        {settings.freeformTemplates.map((template, index) => (
          <div className="settings-list-item" key={template.id}>
            <div className="settings-item-heading">
              <strong>{template.name || `Free template ${index + 1}`}</strong>
              <button
                className="btn btn-ghost btn-compact"
                onClick={() => onChange({
                  ...settings,
                  freeformTemplates: settings.freeformTemplates.filter((_, currentIndex) => currentIndex !== index),
                })}
              >
                Delete
              </button>
            </div>
            <div className="settings-grid">
              <div className="form-field settings-grid-wide">
                <label htmlFor={`${template.id}-free-name`}>Template name</label>
                <input
                  id={`${template.id}-free-name`}
                  value={template.name}
                  onChange={(event) => updateFreeformTemplate(index, { name: event.target.value })}
                />
              </div>
              <div className="form-field settings-grid-wide">
                <label htmlFor={`${template.id}-free-subject`}>Subject</label>
                <input
                  id={`${template.id}-free-subject`}
                  value={template.subject}
                  onChange={(event) => updateFreeformTemplate(index, { subject: event.target.value })}
                />
              </div>
              <div className="form-field settings-grid-wide">
                <label htmlFor={`${template.id}-free-body`}>Message</label>
                <textarea
                  id={`${template.id}-free-body`}
                  rows={8}
                  value={template.body}
                  onChange={(event) => updateFreeformTemplate(index, { body: event.target.value })}
                />
              </div>
            </div>
          </div>
        ))}
        {settings.freeformTemplates.length === 0 && (
          <p className="form-note">No free templates configured.</p>
        )}
      </div>
    </>
  );
}
