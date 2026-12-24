'use client';

import PriceInput from '@/features/admin/PriceInput';
import { categoryLabel } from '@/lib/labels';
import { CATEGORY_KEYS, type ReadingCategory } from '@/lib/readingTypes';
import type { SettingsPanelProps } from './shared';

/** What each report costs. */
export default function PricingPanel({ settings, onChange }: SettingsPanelProps) {
  function setPrice(category: ReadingCategory, tier: 'detail' | 'deepInsights', cents: number) {
    onChange({
      ...settings,
      pricing: { ...settings.pricing, [category]: { ...settings.pricing[category]!, [tier]: cents } },
    });
  }

  return (
    <div className="panel settings-panel">
      <h2 style={{ fontSize: 18, marginBottom: 6 }}>Report pricing</h2>
      <p className="form-note" style={{ marginBottom: 16 }}>Price of each report in USD. The simple report is always free. A detailed report is free during the free days of a new account, which are set under Membership, and always free at a price of 0.</p>
      <table className="data-table">
        <thead><tr><th>Category</th><th>Detailed report</th><th>Deep Insights report</th></tr></thead>
        <tbody>
          {CATEGORY_KEYS.filter((cat) => settings.pricing[cat]).map((cat) => (
            <tr key={cat}>
              <td>{categoryLabel(cat)}</td>
              <td>
                {/* A personal reading is written by a person and has no detailed report. */}
                {cat === 'personal' ? '—' : (
                  <>
                    <span style={{ marginRight: 4 }}>$</span>
                    <PriceInput
                      label={`${categoryLabel(cat)} detailed report price`}
                      cents={settings.pricing[cat]!.detail}
                      onChange={(cents) => setPrice(cat, 'detail', cents)}
                    />
                  </>
                )}
              </td>
              <td>
                <span style={{ marginRight: 4 }}>$</span>
                <PriceInput
                  label={`${categoryLabel(cat)} Deep Insights price`}
                  cents={settings.pricing[cat]!.deepInsights}
                  onChange={(cents) => setPrice(cat, 'deepInsights', cents)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
