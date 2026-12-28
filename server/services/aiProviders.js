'use strict';
// How each kind of AI provider is asked and how its answer is read. Which provider
// is asked, and what is done with the text, is decided in aiReading.js.

const DEFAULT_BASE_URL = {
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
};

// Output tokens for a report of each length (`long` is set by deepInsightsPrompt.js).
// Chinese can take two tokens a character, so 3,200 characters need about 6,500, and the
// JSON around a report some hundreds more.
const OUTPUT_TOKENS = { standard: 5000, long: 8000 };
// Current Claude models and OpenAI's reasoning models think first, and that counts
// against the same limit. Only what is used is paid for.
const THINKING_OUTPUT_TOKENS = 16_000;
// For one call. Reports are written by a queued job, so no request waits for this. Below
// the 300 seconds after which Node's fetch gives up on an answer that has not begun.
const TIMEOUT_MS = { standard: 180_000, long: 240_000 };
// A base URL ending in its own version, such as /v1, /api/paas/v4 or Gemini's
// /v1beta/openai, needs only the method added.
const VERSIONED_PATH = /\/v\d+(beta)?(\/openai)?$/;

const lengthOf = (prompt) => (prompt.long ? 'long' : 'standard');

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

/**
 * Holds the reply to the prompt's schema, where it has one. Anthropic and OpenAI enforce it.
 * DeepSeek, and the services that copy OpenAI's API, are only sure to know "some JSON object":
 * the prompt describes the shape and the review checks it.
 */
function replyFormat(adapter, { format }) {
  if (!format) return {};
  if (adapter === 'anthropic') return { output_config: { format: { type: 'json_schema', schema: format.schema } } };
  return {
    response_format: adapter === 'openai'
      ? { type: 'json_schema', json_schema: { name: format.name, strict: true, schema: format.schema } }
      : { type: 'json_object' },
  };
}

function buildProviderRequest(endpoint, prompt, apiKey) {
  const { system, user } = prompt;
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
        max_tokens: THINKING_OUTPUT_TOKENS,
        system,
        messages: [{ role: 'user', content: user }],
        ...replyFormat(endpoint.adapter, prompt),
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
        ? { max_completion_tokens: THINKING_OUTPUT_TOKENS }
        : { max_tokens: OUTPUT_TOKENS[lengthOf(prompt)] }),
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      ...replyFormat(endpoint.adapter, prompt),
      // DeepSeek thinks before answering unless told not to, which risks running
      // past TIMEOUT_MS or OUTPUT_TOKENS.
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
  anthropic: ['max_tokens', 'refusal', 'model_context_window_exceeded', 'schema_enforcement_failed'],
  // The last one is DeepSeek's.
  openai: ['length', 'content_filter', 'insufficient_system_resource'],
};

/** True when the provider ran out of tokens, refused or filtered the reply, or missed the schema. */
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
 * Asks one provider once. Answers `{ outcome, text, problem, status, inputTokens, outputTokens }`:
 * `failed` is no answer worth reading and `unusable` an answer without a whole report, each with
 * its `problem`; `answered` has the text. Throws when the provider cannot be reached in time.
 */
async function askProvider(endpoint, prompt, apiKey, { fetchImpl = global.fetch, timeoutMs = TIMEOUT_MS[lengthOf(prompt)] } = {}) {
  const request = buildProviderRequest(endpoint, prompt, apiKey);
  const response = await fetchImpl(request.url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify(request.body),
    // Covers reading the body too.
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    return { outcome: 'failed', problem: 'AI provider returned an error', status: response.status, ...tokensOf() };
  }

  const raw = await response.text();
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return { outcome: 'failed', problem: 'AI provider returned malformed JSON', ...tokensOf() };
  }

  const tokens = tokensOf(body);
  // Half a report must never be saved or sent to the customer.
  if (didNotFinish(endpoint.adapter, body)) {
    return { outcome: 'unusable', problem: 'AI provider reply was cut off or refused', ...tokens };
  }
  const text = extractProviderText(endpoint.adapter, body);
  if (!text) return { outcome: 'unusable', problem: 'AI provider returned empty text', ...tokens };
  return { outcome: 'answered', text, ...tokens };
}

module.exports = { askProvider, buildProviderRequest };
