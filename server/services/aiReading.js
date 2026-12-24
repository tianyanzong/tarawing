/**
 * Provider-agnostic Deep Insights generation.
 *
 * Enabled provider entries are stored in the admin settings JSON and tried in
 * order. No AI credentials are read from environment variables.
 */
'use strict';
const { logger } = require('../utils/logger');
const { decryptSecret } = require('./settingsSecurity');
const { getAiEndpoints } = require('./paymentService');

const DEFAULT_BASE_URL = {
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
};

// Room for the longest report asked for (about 900 words), with a wide margin.
const MAX_OUTPUT_TOKENS = 4000;
// OpenAI counts a reasoning model's thinking against the same limit.
const OPENAI_OUTPUT_TOKENS = 16_000;
// A base URL ending in its own version, such as /v1, /api/paas/v4 or Gemini's
// /v1beta/openai, needs only the method added.
const VERSIONED_PATH = /\/v\d+(beta)?(\/openai)?$/;
// Per provider. Reports are written by a queued job, so no request waits for this.
const REQUEST_TIMEOUT_MS = 55_000;

function providerUrl(endpoint) {
  const defaultBase = DEFAULT_BASE_URL[endpoint.adapter];
  const rawBase = endpoint.baseUrl || defaultBase;
  if (!rawBase) throw new Error(`Unsupported AI provider adapter: ${endpoint.adapter}`);

  const url = new URL(rawBase);
  if (url.protocol !== 'https:') throw new Error('AI provider base URLs must use HTTPS.');

  let path = url.pathname.replace(/\/+$/, '');
  if (endpoint.adapter === 'anthropic') {
    if (!path.endsWith('/v1/messages')) {
      path = path.endsWith('/v1') ? `${path}/messages` : `${path}/v1/messages`;
    }
  } else if (['openai', 'deepseek', 'openai_compatible'].includes(endpoint.adapter)) {
    if (!path.endsWith('/chat/completions')) {
      path = VERSIONED_PATH.test(path) ? `${path}/chat/completions` : `${path}/v1/chat/completions`;
    }
  } else {
    throw new Error(`Unsupported AI provider adapter: ${endpoint.adapter}`);
  }

  url.pathname = path;
  url.search = '';
  url.hash = '';
  return url.toString();
}

function buildProviderRequest(endpoint, { system, user }, apiKey) {
  const url = providerUrl(endpoint);
  if (endpoint.adapter === 'anthropic') {
    return {
      url,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: endpoint.model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system,
        messages: [{ role: 'user', content: user }],
      },
    };
  }

  return {
    url,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: {
      model: endpoint.model,
      ...(endpoint.adapter === 'openai'
        ? { max_completion_tokens: OPENAI_OUTPUT_TOKENS }
        : { max_tokens: MAX_OUTPUT_TOKENS }),
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      // DeepSeek thinks before answering unless told not to, which risks running
      // past REQUEST_TIMEOUT_MS or MAX_OUTPUT_TOKENS.
      ...(endpoint.adapter === 'deepseek' && { thinking: { type: 'disabled' } }),
    },
  };
}

function extractProviderText(adapter, responseBody) {
  if (adapter === 'anthropic') {
    return (responseBody.content || [])
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n')
      .trim();
  }
  return String(responseBody.choices?.[0]?.message?.content || '').trim();
}

// Stop reasons that mean the text is partial or withheld. Any other reason, such
// as the "end_turn" or "eos" some gateways send, is taken as a finished reply.
const UNFINISHED = {
  anthropic: ['max_tokens', 'refusal', 'model_context_window_exceeded'],
  // The last one is DeepSeek's.
  openai: ['length', 'content_filter', 'insufficient_system_resource'],
};

/** True when the provider ran out of tokens, refused or filtered the reply. */
function didNotFinish(adapter, responseBody) {
  if (adapter === 'anthropic') return UNFINISHED.anthropic.includes(responseBody.stop_reason);
  return UNFINISHED.openai.includes(responseBody.choices?.[0]?.finish_reason);
}

/** The tokens a provider says it counted; each kind of API names them differently. */
function tokensOf(responseBody) {
  const usage = responseBody?.usage || {};
  const whole = (value) => (Number.isInteger(value) ? value : null);
  return {
    inputTokens: whole(usage.input_tokens ?? usage.prompt_tokens),
    outputTokens: whole(usage.output_tokens ?? usage.completion_tokens),
  };
}

/**
 * `review` may refuse a reply, which sends the request to the next provider, or say
 * that it `needsPerson`, which ends the search. `recordCall` hears of every call made.
 */
async function generateAiReading(prompt, dependencies = {}) {
  const loadEndpoints = dependencies.loadEndpoints || getAiEndpoints;
  const fetchImpl = dependencies.fetchImpl || global.fetch;
  const log = dependencies.logger || logger;
  const timeoutMs = dependencies.timeoutMs || REQUEST_TIMEOUT_MS;
  const review = dependencies.review || ((text) => ({ ok: true, text }));
  const recordCall = dependencies.recordCall || (async () => {});

  let endpoints;
  try {
    endpoints = await loadEndpoints();
  } catch (err) {
    log.error('Could not load AI provider settings', { err });
    return { ok: false, error: 'Could not load AI provider settings.' };
  }

  const candidates = (Array.isArray(endpoints) ? endpoints : [])
    .filter((endpoint) => endpoint?.enabled && endpoint?.id)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  if (candidates.length === 0) {
    return { ok: false, final: true, error: 'No enabled AI providers are configured.' };
  }

  let attempts = 0;
  let refusal = null;
  for (const endpoint of candidates) {
    if (!endpoint.apiKeyEncrypted) {
      log.error('AI provider has no API key', {
        providerId: endpoint.id,
        providerName: endpoint.name,
      });
      continue;
    }

    attempts += 1;
    let outcome = 'failed';
    let responseBody;
    try {
      const apiKey = decryptSecret(endpoint.apiKeyEncrypted);
      const request = buildProviderRequest(endpoint, prompt, apiKey);
      const response = await fetchImpl(request.url, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify(request.body),
        // Covers reading the body too.
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        log.error('AI provider returned an error', {
          providerId: endpoint.id,
          providerName: endpoint.name,
          status: response.status,
        });
        continue;
      }

      const raw = await response.text();
      try {
        responseBody = JSON.parse(raw);
      } catch {
        log.error('AI provider returned malformed JSON', {
          providerId: endpoint.id,
          providerName: endpoint.name,
        });
        continue;
      }

      outcome = 'unusable';
      // Half a report must never be saved or sent to the customer.
      if (didNotFinish(endpoint.adapter, responseBody)) {
        log.error('AI provider reply was cut off or refused', {
          providerId: endpoint.id,
          providerName: endpoint.name,
        });
        continue;
      }

      const text = extractProviderText(endpoint.adapter, responseBody);
      if (!text) {
        log.error('AI provider returned empty text', {
          providerId: endpoint.id,
          providerName: endpoint.name,
        });
        continue;
      }

      const checked = review(text);
      if (!checked.ok) {
        refusal = checked.reason;
        log.error('AI provider reply was not usable', {
          providerId: endpoint.id,
          providerName: endpoint.name,
          reason: checked.reason,
        });
        // Another provider, or another try, would only be asked to ignore the warning.
        if (checked.needsPerson) return { ok: false, final: true, error: checked.reason };
        continue;
      }

      outcome = 'used';
      return {
        ok: true,
        text: checked.text,
        providerId: endpoint.id,
        providerName: endpoint.name,
      };
    } catch (err) {
      log.error('AI provider attempt failed', {
        err,
        providerId: endpoint.id,
        providerName: endpoint.name,
      });
    } finally {
      await recordCall({ providerId: endpoint.id, model: endpoint.model, outcome, ...tokensOf(responseBody) })
        .catch((err) => log.error('Could not record an AI call', { err, providerId: endpoint.id }));
    }
  }

  if (attempts === 0) {
    return { ok: false, final: true, error: 'Enabled AI providers do not have API keys configured.' };
  }
  return {
    ok: false,
    error: refusal || 'All enabled AI providers failed. Check Admin > Settings > AI mechanism.',
  };
}

module.exports = {
  buildProviderRequest,
  extractProviderText,
  generateAiReading,
};
