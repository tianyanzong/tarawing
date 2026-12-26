/**
 * Provider-agnostic Deep Insights generation.
 *
 * Enabled provider entries are stored in the admin settings JSON and tried in
 * order. No AI credentials are read from environment variables.
 */
'use strict';
const { logger } = require('../utils/logger');
const { decryptSecret } = require('./secretBox');
const { askProvider } = require('./aiProviders');
const { getAiEndpoints } = require('./aiSettingsService');

const usableInOrder = (endpoints) => (Array.isArray(endpoints) ? endpoints : [])
  .filter((endpoint) => endpoint?.enabled && endpoint?.id)
  .sort((a, b) => (a.order || 0) - (b.order || 0));

/**
 * One provider's try at the report: `{ text }` when it can be used, else `{ refusal, needsPerson }`
 * with what `review` had against it, if it came that far. Never throws.
 */
async function tryEndpoint(endpoint, prompt, { log, review, recordCall, ...options }) {
  const provider = { providerId: endpoint.id, providerName: endpoint.name };
  const call = { providerId: endpoint.id, model: endpoint.model, outcome: 'failed', inputTokens: null, outputTokens: null };
  try {
    const answer = await askProvider(endpoint, prompt, decryptSecret(endpoint.apiKeyEncrypted), options);
    Object.assign(call, { inputTokens: answer.inputTokens, outputTokens: answer.outputTokens });
    if (answer.outcome !== 'answered') {
      call.outcome = answer.outcome;
      log.error(answer.problem, { ...provider, ...(answer.status ? { status: answer.status } : {}) });
      return {};
    }

    call.outcome = 'unusable';
    const checked = review(answer.text);
    if (!checked.ok) {
      log.error('AI provider reply was not usable', { ...provider, reason: checked.reason });
      return { refusal: checked.reason, needsPerson: checked.needsPerson };
    }
    call.outcome = 'used';
    return { text: checked.text };
  } catch (err) {
    log.error('AI provider attempt failed', { err, ...provider });
    return {};
  } finally {
    await recordCall(call).catch((err) => log.error('Could not record an AI call', { err, providerId: endpoint.id }));
  }
}

/**
 * `review` may refuse a reply, which sends the request to the next provider, or say
 * that it `needsPerson`, which ends the search. `recordCall` hears of every call made.
 */
async function generateAiReading(prompt, {
  loadEndpoints = getAiEndpoints,
  fetchImpl,
  timeoutMs,
  logger: log = logger,
  review = (text) => ({ ok: true, text }),
  recordCall = async () => {},
} = {}) {
  let endpoints;
  try {
    endpoints = await loadEndpoints();
  } catch (err) {
    log.error('Could not load AI provider settings', { err });
    return { ok: false, error: 'Could not load AI provider settings.' };
  }

  const candidates = usableInOrder(endpoints);
  if (candidates.length === 0) {
    return { ok: false, final: true, error: 'No enabled AI providers are configured.' };
  }

  let attempts = 0;
  let refusal = null;
  for (const endpoint of candidates) {
    if (!endpoint.apiKeyEncrypted) {
      log.error('AI provider has no API key', { providerId: endpoint.id, providerName: endpoint.name });
      continue;
    }

    attempts += 1;
    const result = await tryEndpoint(endpoint, prompt, { log, review, recordCall, fetchImpl, timeoutMs });
    if (result.text !== undefined) {
      return { ok: true, text: result.text, providerId: endpoint.id, providerName: endpoint.name };
    }
    // Another provider, or another try, would only be asked to ignore the warning.
    if (result.needsPerson) return { ok: false, final: true, error: result.refusal };
    refusal = result.refusal || refusal;
  }

  if (attempts === 0) {
    return { ok: false, final: true, error: 'Enabled AI providers do not have API keys configured.' };
  }
  return {
    ok: false,
    error: refusal || 'All enabled AI providers failed. Check Admin > Settings > AI mechanism.',
  };
}

module.exports = { generateAiReading };
