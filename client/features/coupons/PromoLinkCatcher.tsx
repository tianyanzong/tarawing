'use client';

import { useEffect } from 'react';
import { useDraft, useSession } from '@/state/sessionStore';
import { codeOfLink } from './promoLink';

/** Keeps the discount code of the link somebody came with until they pay for something. */
export default function PromoLinkCatcher() {
  const { ready } = useSession();
  const [, setDraft] = useDraft('promotion');

  useEffect(() => {
    const code = codeOfLink(window.location.search);
    if (ready && code) setDraft({ code });
  }, [ready, setDraft]);

  return null;
}
