'use client';
import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import Notice from './Notice';

/** Shown in place of a page that threw while it was drawn. */
export default function CrashNotice({ reset }: { reset: () => void }) {
  const router = useRouter();
  // `reset` alone draws the same answer again; a page made on the server is asked for anew.
  const retry = () => startTransition(() => { router.refresh(); reset(); });
  return (
    <Notice title="Something went wrong" message="This page could not be shown. Try again, or come back a little later.">
      <button type="button" className="btn" onClick={retry}>Try again</button>
    </Notice>
  );
}
