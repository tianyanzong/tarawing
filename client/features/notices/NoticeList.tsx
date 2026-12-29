'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import type { Notification } from '@/lib/types';

// The server sends no more than this (`listForUser`).
const MOST = 50;

interface NoticeListProps {
  notices: Notification[];
  onRead: (notice: Notification) => Promise<void>;
  /** The customer follows a notice to its page. */
  onLeave: () => void;
}

function Words({ notice }: { notice: Notification }) {
  return (
    <>
      {notice.title && <strong>{notice.title}</strong>}
      <span className="pre-line">{notice.message}</span>
      <time dateTime={notice.createdAt}>{new Date(notice.createdAt).toLocaleDateString()}</time>
    </>
  );
}

export default function NoticeList({ notices, onRead, onLeave }: NoticeListProps) {
  async function follow(event: MouseEvent, notice: Notification, link: string) {
    // In a new tab: this page stays as it is.
    if (event.ctrlKey || event.metaKey || event.shiftKey) { void onRead(notice); return; }
    if (new URL(link, window.location.origin).pathname !== window.location.pathname) {
      void onRead(notice);
      onLeave();
      return;
    }
    // Already on that page, which still shows what it was before the news: load it again.
    event.preventDefault();
    await onRead(notice);
    window.history.replaceState(null, '', link);
    window.location.reload();
  }

  if (!notices.length) return <p className="form-note">Nothing yet. News about your reports, orders and membership appears here.</p>;
  return (
    <>
      <ul className="notice-list">
        {notices.map((notice) => (
          <li key={notice.id} className={notice.isRead ? undefined : 'is-unread'}>
            {!notice.isRead && <span className="sr-only">Unread</span>}
            {notice.link
              ? <Link href={notice.link} className="notice-list__words" onClick={(event) => follow(event, notice, notice.link!)}><Words notice={notice} /></Link>
              : <div className="notice-list__words"><Words notice={notice} /></div>}
            {!notice.link && !notice.isRead && (
              <button type="button" className="btn btn-ghost btn-compact" onClick={() => onRead(notice)}>Mark as read</button>
            )}
          </li>
        ))}
      </ul>
      {notices.length >= MOST && <p className="form-note mt-8">These are your latest {MOST}.</p>}
    </>
  );
}
