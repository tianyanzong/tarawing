'use strict';
// What the admin membership page shows and saves.
const { CONSULTATION, DETAIL, productKeys, settingsFromApi, settingsToApi } = require('../domain/membership');
const { saveMembershipSettings } = require('./membershipSettingsService');
const { baseCentsOf, priceBasis } = require('./pricingService');

const CATEGORY_NAME = {
  tarot: 'Tarot', astrology: 'Astrology', spreads: 'Spreads', transit: 'Transit', synastry: 'Synastry',
  forecast: 'Year-ahead forecast', personal: 'Personal reading', relationship: 'Relationship',
};
const labelOf = (key) => {
  if (key === CONSULTATION) return 'Consultation (manual answer)';
  if (key === DETAIL) return 'Detailed report (each category has its own price, set in Site settings)';
  return `Deep Insights: ${CATEGORY_NAME[key.slice('deep_insights_'.length)]}`;
};

async function getAdminView() {
  const basis = await priceBasis(null);
  // The detailed report's list price differs by category, so it has no single number here.
  const products = productKeys().map((key) => ({
    key, label: labelOf(key), baseCents: key === DETAIL ? null : baseCentsOf(basis, key),
  }));
  return { settings: settingsToApi(basis.settings), products };
}

async function saveFromAdmin(input, admin) {
  await saveMembershipSettings(settingsFromApi(input), admin);
  return getAdminView();
}

module.exports = { getAdminView, saveFromAdmin };
