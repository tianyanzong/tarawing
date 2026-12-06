'use client';

import { useNotices } from './useNotices';

/** Unread messages about payments and reports. */
export default function Notices() {
  const { notices, dismiss } = useNotices();
  if (!notices.length) return null;
  return (
    <section className="panel notices" aria-label="Messages">
      <ul>
        {notices.map((notice) => (
          <li key={notice.id}>
            <span>{notice.message}</span>
            <time dateTime={notice.createdAt}>{new Date(notice.createdAt).toLocaleDateString()}</time>
            <button className="btn btn-ghost btn-compact" onClick={() => dismiss(notice.id)}>Dismiss</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
