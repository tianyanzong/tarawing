'use client';

import type { PdfTemplate, PdfTemplateKind, TemplateStatus } from '@/lib/types';
import { newId, type SettingsPanelProps } from '../shared';
import { anyEnabled, withTemplateChange } from './shared';

const PDF_KIND_LABEL: Record<PdfTemplateKind, string> = {
  detail: 'Detailed report',
  deep_insights: 'Deep Insights report',
};

/** The layouts of the exported reports. */
export default function PdfTemplates({ settings, onChange }: SettingsPanelProps) {
  const updatePdfTemplate = (index: number, patch: Partial<PdfTemplate>) => onChange({
    ...settings, pdfTemplates: withTemplateChange(settings.pdfTemplates, index, patch),
  });

  function addPdfTemplate() {
    const createdAt = new Date().toISOString();
    onChange({
      ...settings,
      pdfTemplates: [{
        id: newId('pdf'),
        name: 'New PDF template',
        kind: 'detail',
        status: 'disabled',
        content: [
          '{{title}}',
          'Type: {{type}}',
          'Generated: {{generated_at}}',
          'Question: {{question}}',
          '',
          '{{report_body}}',
          '',
          '{{footer}}',
        ].join('\n'),
        createdAt,
        updatedAt: createdAt,
      }, ...settings.pdfTemplates],
    });
  }

  return (
    <>
      <div className="settings-section-heading template-section-heading">
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 6 }}>PDF report templates</h2>
          <p className="form-note">
            Only one template per report tier can be enabled. Otherwise, the code default is used.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={addPdfTemplate}>Add PDF template</button>
      </div>
      <p className="form-note template-help">
        Placeholders: {'{{title}}'}, {'{{type}}'}, {'{{generated_at}}'}, {'{{question}}'},
        {' '}{'{{category}}'}, {'{{report_body}}'}, {'{{footer}}'}
      </p>
      {!anyEnabled(settings.pdfTemplates) && <p className="form-note">Using built-in defaults for both PDF report tiers.</p>}

      <div className="settings-list">
        {settings.pdfTemplates.map((template, index) => (
          <div className="settings-list-item" key={template.id}>
            <div className="settings-item-heading">
              <strong>{template.name || `PDF template ${index + 1}`}</strong>
              <div className="settings-item-actions">
                <span className={`tag ${template.status === 'enabled' ? 'tag--gold' : ''}`}>{template.status}</span>
                <button
                  className="btn btn-ghost btn-compact"
                  disabled={template.status === 'enabled'}
                  title={template.status === 'enabled' ? 'Enable another template for this report tier before deleting this one.' : undefined}
                  onClick={() => onChange({
                    ...settings,
                    pdfTemplates: settings.pdfTemplates.filter((_, currentIndex) => currentIndex !== index),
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
                  onChange={(event) => updatePdfTemplate(index, { name: event.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${template.id}-kind`}>Report tier</label>
                <select
                  id={`${template.id}-kind`}
                  value={template.kind}
                  onChange={(event) => updatePdfTemplate(index, { kind: event.target.value as PdfTemplateKind })}
                >
                  {Object.entries(PDF_KIND_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor={`${template.id}-status`}>Status</label>
                <select
                  id={`${template.id}-status`}
                  value={template.status}
                  onChange={(event) => updatePdfTemplate(index, { status: event.target.value as TemplateStatus })}
                >
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
              <div className="form-field settings-grid-wide">
                <label htmlFor={`${template.id}-content`}>Template content</label>
                <textarea
                  id={`${template.id}-content`}
                  rows={12}
                  value={template.content}
                  onChange={(event) => updatePdfTemplate(index, { content: event.target.value })}
                />
              </div>
            </div>
          </div>
        ))}
        {settings.pdfTemplates.length === 0 && (
          <p className="form-note">No custom PDF templates configured.</p>
        )}
      </div>
    </>
  );
}
