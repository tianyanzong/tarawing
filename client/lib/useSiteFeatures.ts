'use client';

import { useEffect, useState } from 'react';
import { api } from './api';

/** Whether consultations are open: null until the server has said. */
export function useConsultationsOpen() {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    api.get<{ consultationsEnabled?: boolean }>('/api/settings')
      .then((settings) => setOpen(!!settings?.consultationsEnabled))
      // An entry that cannot be confirmed stays hidden.
      .catch(() => setOpen(false));
  }, []);
  return open;
}
