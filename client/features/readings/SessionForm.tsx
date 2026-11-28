'use client';

import { useSession } from '@/state/sessionStore';

/** Holds inputs back until saved values are in, so a restore never overwrites typing. */
export default function SessionForm({ children }: { children: React.ReactNode }) {
  const { ready } = useSession();
  return <fieldset className="session-form" disabled={!ready}>{children}</fieldset>;
}
