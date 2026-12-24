'use client';

import { useState } from 'react';
import { imageUrl } from '@/lib/api';
import type { PaymentMethod } from '@/lib/types';
import { moveItem, newId, type SettingsPanelProps } from './shared';

function readQrImage(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    return Promise.reject(new Error('Choose a PNG, JPEG, or WebP image.'));
  }
  if (file.size > 1024 * 1024) {
    return Promise.reject(new Error('QR images must be 1 MiB or smaller.'));
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.readAsDataURL(file);
  });
}

/** The QR payment methods; only a super admin changes them. */
export default function PaymentPanel({ settings, onChange, isSuper }: SettingsPanelProps & { isSuper: boolean }) {
  const [error, setError] = useState<string | null>(null);

  function setPaymentMethod(index: number, patch: Partial<PaymentMethod>) {
    const paymentMethods = settings.paymentMethods.map((method, i) => (
      i === index ? { ...method, ...patch } : method
    ));
    onChange({ ...settings, paymentMethods });
  }

  function addPaymentMethod() {
    onChange({
      ...settings,
      paymentMethods: [...settings.paymentMethods, {
        id: newId('pm'),
        name: 'New payment method',
        enabled: false,
        qrImage: '',
        order: settings.paymentMethods.length,
      }],
    });
  }

  function movePaymentMethod(index: number, delta: number) {
    onChange({ ...settings, paymentMethods: moveItem(settings.paymentMethods, index, delta) });
  }

  async function chooseQrImage(index: number, file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setPaymentMethod(index, { qrImage: await readQrImage(file) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the QR image.');
    }
  }

  return (
    <div className="panel settings-panel">
      <div className="settings-section-heading">
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 6 }}>Payment methods</h2>
          <p className="form-note">Only enabled methods with a QR image appear in the customer payment dialog.</p>
          {!isSuper && <p className="form-note">Only a super admin can change payment methods.</p>}
        </div>
        {isSuper && <button className="btn btn-ghost" onClick={addPaymentMethod}>Add payment method</button>}
      </div>

      {error && <p className="form-error">{error}</p>}
      <fieldset className="settings-fieldset settings-list" disabled={!isSuper}>
        {settings.paymentMethods.map((method, index) => (
          <div className="settings-list-item payment-method-item" key={method.id}>
            <div className="payment-method-editor">
              <div className="form-field">
                <label htmlFor={`${method.id}-name`}>Payment method name</label>
                <input id={`${method.id}-name`} value={method.name} onChange={(e) => setPaymentMethod(index, { name: e.target.value })} />
              </div>
              <label className="settings-check">
                <input type="checkbox" checked={method.enabled} onChange={(e) => setPaymentMethod(index, { enabled: e.target.checked })} />
                Enabled
              </label>
              <div className="form-field">
                <label htmlFor={`${method.id}-qr`}>QR image for {method.name}</label>
                <input id={`${method.id}-qr`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => chooseQrImage(index, e.target.files?.[0])} />
              </div>
              <div className="settings-item-actions">
                <button className="btn btn-ghost btn-compact" onClick={() => movePaymentMethod(index, -1)} disabled={index === 0} aria-label={`Move ${method.name} up`}>Up</button>
                <button className="btn btn-ghost btn-compact" onClick={() => movePaymentMethod(index, 1)} disabled={index === settings.paymentMethods.length - 1} aria-label={`Move ${method.name} down`}>Down</button>
                <button
                  className="btn btn-ghost btn-compact"
                  onClick={() => onChange({
                    ...settings,
                    paymentMethods: settings.paymentMethods.filter((_, i) => i !== index),
                  })}
                >
                  Remove
                </button>
              </div>
            </div>
            {method.qrImage
              // eslint-disable-next-line @next/next/no-img-element -- an uploaded QR code, which the optimizer cannot improve
              ? <img className="qr-preview" src={imageUrl(method.qrImage)} alt={`${method.name} QR code`} />
              : <div className="qr-preview qr-preview--empty">No QR image</div>}
          </div>
        ))}
        {settings.paymentMethods.length === 0 && (
          <p className="form-note">No payment methods configured.</p>
        )}
      </fieldset>
    </div>
  );
}
