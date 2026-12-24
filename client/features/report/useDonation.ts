'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { loadSiteSettings } from '@/lib/siteSettings';
import type { PaymentMethod } from '@/lib/types';

/** The admin's donation message, when switched on. Failing to load it is silent. */
export function useDonation() {
  const [message, setMessage] = useState('');
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);

  useEffect(() => {
    loadSiteSettings()
      .then((settings) => setMessage(settings?.donationEnabled ? settings.donationMessage ?? '' : ''))
      .catch(() => setMessage(''));
  }, []);

  const showMethods = () => {
    api.get<PaymentMethod[]>('/api/payment-methods').then(setMethods).catch(() => setMethods([]));
  };

  return { message, methods, showMethods };
}
