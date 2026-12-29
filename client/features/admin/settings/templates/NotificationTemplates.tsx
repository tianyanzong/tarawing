'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { NoticeWording } from '@/lib/types';
import type { SettingsPanelProps } from '../shared';

/** What the notices under the customer's bell say. Only the changed ones are saved; the others keep the built-in text. */
export default function NotificationTemplates({ settings, onChange }: SettingsPanelProps) {
  const [builtIn, setBuiltIn] = useState<NoticeWording[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const own = settings.notificationTemplates ?? [];

  useEffect(() => {
    api.get<NoticeWording[]>('/api/admin/notification-texts', true)
      .then(setBuiltIn)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the notifications.'));
  }, []);

  function change(notice: NoticeWording, words: { title: string; message: string }) {
    const others = own.filter((template) => template.kind !== notice.kind);
    const isBuiltIn = words.title === notice.title && words.message === notice.message;
    onChange({
      ...settings,
      notificationTemplates: isBuiltIn ? others : [...others, { kind: notice.kind, ...words, updatedAt: new Date().toISOString() }],
    });
  }

  return (
    <>
      <h2 className="panel-title mb-6">Notification templates</h2>
      <p className="form-note mb-20">
        The messages customers find under the bell at the top of the site. Each is sent by itself when its event happens, and
        opens the report, question or page it is about. A change counts for notices sent from then on. Emails have their own texts.
      </p>
      {error && <p className="form-error">{error}</p>}
      {!builtIn && !error && <p className="form-note">Loading…</p>}
      <div className="settings-list">
        {builtIn?.map((notice) => {
          const changed = own.find((template) => template.kind === notice.kind);
          const { title, message } = changed ?? notice;
          return (
            <details className="settings-list-item" key={notice.kind}>
              <summary>
                <strong>{notice.label}</strong> <span className={`tag ${changed ? 'tag--gold' : ''}`}>{changed ? 'changed' : 'built-in'}</span>
              </summary>
              <div className="form-field mt-16">
                <label htmlFor={`${notice.kind}-title`}>Title</label>
                <input id={`${notice.kind}-title`} maxLength={100} value={title}
                  onChange={(event) => change(notice, { title: event.target.value, message })} />
              </div>
              <div className="form-field">
                <label htmlFor={`${notice.kind}-message`}>Message</label>
                <textarea id={`${notice.kind}-message`} rows={4} maxLength={1000} value={message}
                  onChange={(event) => change(notice, { title, message: event.target.value })} />
              </div>
              {notice.placeholders.length > 0 && (
                <p className="form-note">
                  Placeholders: {notice.placeholders.map(({ name, meaning }) => `{{${name}}} (${meaning})`).join(', ')}
                </p>
              )}
              {changed && (
                <button type="button" className="btn btn-ghost btn-compact mt-8" onClick={() => change(notice, notice)}>Use the built-in text</button>
              )}
            </details>
          );
        })}
      </div>
    </>
  );
}
