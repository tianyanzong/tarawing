'use client';

import { useEffect } from 'react';

/** Goes to the part of the page the address names (`#…`), which the browser cannot do for a part that is loaded later. */
export function useScrollToAddress() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
}
