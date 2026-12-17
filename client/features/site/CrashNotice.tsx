'use client';
import Notice from './Notice';

/** Shown in place of a page that threw while it was drawn. */
export default function CrashNotice({ reset }: { reset: () => void }) {
  return (
    <Notice title="Something went wrong" message="This page could not be shown. Try again, or come back a little later.">
      <button type="button" className="btn" onClick={reset}>Try again</button>
    </Notice>
  );
}
