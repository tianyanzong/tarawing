'use client';

import { useState } from 'react';

const AMOUNT = /^\d{0,7}(\.\d{0,2})?$/;

/**
 * A dollar amount held in cents. What is typed stays as typed until the field is
 * left; reformatting on every key made "12.50" come out as "1.00".
 */
export default function PriceInput({ cents, label, onChange }: {
  cents: number;
  label: string;
  onChange: (cents: number) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      className="input-price"
      value={typed ?? (cents / 100).toFixed(2)}
      onChange={(event) => {
        const next = event.target.value;
        if (!AMOUNT.test(next)) return;
        setTyped(next);
        // An empty field keeps the last price until a number is entered.
        if (next !== '' && next !== '.') onChange(Math.round(Number(next) * 100));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}
