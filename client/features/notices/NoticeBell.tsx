'use client';

import { useEffect, useRef, useState } from 'react';
import NoticeList from './NoticeList';
import { useNotices } from './useNotices';

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
      <path d="M10 21a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

/** The bell at the top of every page: how many notices are unread, and the list of them. */
export default function NoticeBell() {
  const [open, setOpen] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { unread, notices, error, load, markRead, markAllRead } = useNotices();

  useEffect(() => {
    if (!open) return undefined;
    const onPress = (event: PointerEvent) => { if (!area.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function toggle() {
    if (!open) load();
    setOpen(!open);
  }

  return (
    <div className="notice-bell" ref={area}>
      <button
        ref={button} type="button" className="notice-bell__button" aria-expanded={open} aria-controls="notice-panel"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={toggle}
      >
        <BellIcon />
        {unread > 0 && <span className="notice-bell__count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <section id="notice-panel" className="notice-panel" aria-label="Notifications">
          <div className="notice-panel__head">
            <h2 className="small-title">Notifications</h2>
            {unread > 0 && !!notices?.length && (
              <button type="button" className="btn btn-ghost btn-compact" onClick={markAllRead}>Mark all as read</button>
            )}
          </div>
          {error && <p className="form-error">{error}</p>}
          {!notices && !error && <p className="form-note">Loading…</p>}
          {notices && <NoticeList notices={notices} onRead={markRead} onLeave={() => setOpen(false)} />}
        </section>
      )}
    </div>
  );
}
