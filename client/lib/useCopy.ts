'use client';

import { useState } from 'react';

/** Copies a text. `copied` is null before the first try, and false when the browser refused. */
export function useCopy() {
  const [copied, setCopied] = useState<boolean | null>(null);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return { copied, copy };
}
