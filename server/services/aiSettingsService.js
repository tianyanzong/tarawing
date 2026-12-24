'use strict';
// The AI part of the site settings: whether drafts are written by themselves, and by whom.
const settingsRepo = require('../repositories/settings');

async function getAiMechanismSettings(database) {
  const site = await settingsRepo.getSiteValue(database);
  return site.aiMechanism || { autoGenerateOnPayment: true };
}

/** The providers that are switched on, in the order they are tried. */
async function getAiEndpoints(database) {
  const mechanism = await getAiMechanismSettings(database);
  if (!Array.isArray(mechanism.endpoints)) return [];
  return mechanism.endpoints
    .filter((endpoint) => endpoint?.enabled && endpoint?.id)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

module.exports = { getAiEndpoints, getAiMechanismSettings };
