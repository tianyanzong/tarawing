'use client';

import { useState } from 'react';
import type { SettingsPanelProps } from '../shared';
import EmailTemplates from './EmailTemplates';
import FreeformTemplates from './FreeformTemplates';
import NotificationTemplates from './NotificationTemplates';
import PdfTemplates from './PdfTemplates';

/** Texts tied to an event (emails, PDF layouts), the notices in the account, and free ones. */
export default function TemplatesPanel({ isSuper, ...props }: SettingsPanelProps & { isSuper: boolean }) {
  const [section, setSection] = useState<'event' | 'notification' | 'freeform'>('event');

  return (
    <div className="panel settings-panel">
      <div className="settings-tabs template-subtabs" role="tablist" aria-label="Template sections">
        <button className={`tab-btn ${section === 'event' ? 'is-active' : ''}`} onClick={() => setSection('event')}>
          Event templates
        </button>
        <button className={`tab-btn ${section === 'notification' ? 'is-active' : ''}`} onClick={() => setSection('notification')}>
          Notification templates
        </button>
        <button className={`tab-btn ${section === 'freeform' ? 'is-active' : ''}`} onClick={() => setSection('freeform')}>
          Free templates
        </button>
      </div>

      {section === 'event' && (
        <>
          <EmailTemplates {...props} isSuper={isSuper} />
          <PdfTemplates {...props} />
        </>
      )}
      {section === 'notification' && <NotificationTemplates {...props} />}
      {section === 'freeform' && <FreeformTemplates {...props} />}
    </div>
  );
}
