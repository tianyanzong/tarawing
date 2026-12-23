'use client';

import { imageUrl } from '@/lib/api';
import { useDonation } from './useDonation';

/** Shown beside the free detailed report. Giving creates no order. */
export default function DonationPrompt() {
  const { message, methods, showMethods } = useDonation();
  if (!message) return null;

  return (
    <aside className="donation-prompt" aria-label="Support Tarawing">
      <p>{message}</p>
      {methods === null && (
        <button className="btn btn-ghost btn-compact" onClick={showMethods}>Make a donation</button>
      )}
      {methods && methods.length === 0 && <p className="form-note">Donations cannot be received right now. Thank you for thinking of it.</p>}
      {methods && methods.length > 0 && (
        <div className="payment-method-grid">
          {methods.map((method) => (
            <figure key={method.id} className="payment-method-option">
              <figcaption>{method.name}</figcaption>
              {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded QR code, which the optimizer cannot improve */}
              <img src={imageUrl(method.qrImage)} alt={`${method.name} QR code`} />
            </figure>
          ))}
        </div>
      )}
    </aside>
  );
}
