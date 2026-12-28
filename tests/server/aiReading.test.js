'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.SETTINGS_ENCRYPTION_KEY = 'test-settings-encryption-key';

const { buildProviderRequest } = serverRequire('./services/aiProviders');
const { generateAiReading } = serverRequire('./services/aiReading');
const { encryptSecret } = serverRequire('./services/secretBox');

const silentLogger = { info() {}, warn() {}, debug() {}, error() {} };

function endpoint(overrides) {
  return {
    id: 'aip_test',
    name: 'Test provider',
    adapter: 'openai',
    model: 'test-model',
    enabled: true,
    order: 0,
    apiKeyEncrypted: encryptSecret('sk-test-secret'),
    ...overrides,
  };
}

test('falls back to the next enabled provider in configured order', async () => {
  const attempts = [];
  const fetchImpl = async (url) => {
    attempts.push(url);
    if (url.includes('anthropic')) {
      return new Response('provider unavailable', { status: 500 });
    }
    return new Response(JSON.stringify({
      choices: [{ message: { content: 'Second provider answer' } }],
    }), { status: 200 });
  };

  const result = await generateAiReading(
    { type: 'tarot', question: 'Test', cards: [] },
    {
      fetchImpl,
      logger: silentLogger,
      loadEndpoints: async () => [
        endpoint({
          id: 'aip_anth',
          name: 'Anthropic primary',
          adapter: 'anthropic',
          order: 0,
        }),
        endpoint({
          id: 'aip_openai',
          name: 'OpenAI backup',
          adapter: 'openai',
          model: 'gpt-4.1-mini',
          order: 1,
        }),
      ],
    },
  );

  assert.equal(result.ok, true);
  assert.equal(result.text, 'Second provider answer');
  assert.equal(result.providerId, 'aip_openai');
  assert.equal(result.providerName, 'OpenAI backup');
  assert.equal(attempts.length, 2);
});

test('ignores disabled providers and skips missing encrypted keys', async () => {
  const urls = [];
  const result = await generateAiReading(
    { type: 'tarot', cards: [] },
    {
      fetchImpl: async (url) => {
        urls.push(url);
        return new Response(JSON.stringify({
          choices: [{ message: { content: 'Enabled answer' } }],
        }), { status: 200 });
      },
      logger: silentLogger,
      loadEndpoints: async () => [
        endpoint({ id: 'disabled', enabled: false }),
        endpoint({ id: 'missing-key', apiKeyEncrypted: '' }),
        endpoint({ id: 'enabled', name: 'Enabled', order: 2 }),
      ],
    },
  );

  assert.equal(result.ok, true);
  assert.equal(result.providerId, 'enabled');
  assert.equal(urls.length, 1);
});

test('builds Anthropic and custom OpenAI-compatible requests', () => {
  const anthropic = buildProviderRequest(
    endpoint({
      adapter: 'anthropic',
      baseUrl: 'https://api.anthropic.com',
      model: 'claude-test',
    }),
    PROMPT,
    'sk-anthropic',
  );
  const custom = buildProviderRequest(
    endpoint({
      adapter: 'openai_compatible',
      baseUrl: 'https://ai.example.com/v1',
      model: 'custom-model',
    }),
    PROMPT,
    'sk-custom',
  );

  assert.equal(anthropic.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(anthropic.headers['x-api-key'], 'sk-anthropic');
  assert.equal(custom.url, 'https://ai.example.com/v1/chat/completions');
  assert.equal(custom.headers.authorization, 'Bearer sk-custom');
  assert.equal(custom.body.model, 'custom-model');
});

test('returns a redacted aggregate error when every provider fails', async () => {
  const result = await generateAiReading(
    { type: 'tarot', cards: [] },
    {
      fetchImpl: async () => new Response('bad key sk-test-secret', { status: 401 }),
      logger: silentLogger,
      loadEndpoints: async () => [
        endpoint({ id: 'a', name: 'Provider A', order: 0 }),
        endpoint({ id: 'b', name: 'Provider B', order: 1 }),
      ],
    },
  );

  assert.equal(result.ok, false);
  assert.match(result.error, /all enabled ai providers failed/i);
  assert.equal(result.error.includes('sk-test-secret'), false);
});

test('a report is held to its schema where the provider can do so, and to JSON elsewhere', () => {
  const format = { name: 'report', schema: { type: 'object' } };
  const body = (adapter, prompt) => buildProviderRequest(
    endpoint({ adapter, baseUrl: adapter === 'openai_compatible' ? BACKUP : '' }), prompt, 'sk',
  ).body;
  const asked = { ...PROMPT, format };
  assert.deepEqual(body('anthropic', asked).output_config, { format: { type: 'json_schema', schema: format.schema } });
  assert.deepEqual(body('openai', asked).response_format, {
    type: 'json_schema', json_schema: { name: 'report', strict: true, schema: format.schema },
  });
  for (const adapter of ['deepseek', 'openai_compatible']) {
    assert.deepEqual(body(adapter, asked).response_format, { type: 'json_object' }, adapter);
  }
  for (const adapter of ['anthropic', 'openai', 'deepseek', 'openai_compatible']) {
    assert.equal('response_format' in body(adapter, PROMPT) || 'output_config' in body(adapter, PROMPT), false, adapter);
  }
});

test('a reply that missed the schema is not accepted', async () => {
  const result = await generateAiReading(PROMPT, {
    fetchImpl: async () => reply({ content: [{ type: 'text', text: '{"summary":"Half' }], stop_reason: 'schema_enforcement_failed' }),
    logger: silentLogger,
    loadEndpoints: async () => [endpoint({ adapter: 'anthropic' })],
  });
  assert.equal(result.ok, false);
});

test('sends the rules apart from the reading data', () => {
  const openai = buildProviderRequest(endpoint({ adapter: 'openai' }), { system: 'Rules', user: 'Data' }, 'sk');
  assert.deepEqual(openai.body.messages, [{ role: 'system', content: 'Rules' }, { role: 'user', content: 'Data' }]);
  const anthropic = buildProviderRequest(endpoint({ adapter: 'anthropic' }), { system: 'Rules', user: 'Data' }, 'sk');
  assert.equal(anthropic.body.system, 'Rules');
  assert.deepEqual(anthropic.body.messages, [{ role: 'user', content: 'Data' }]);
});

const reply = (body) => new Response(JSON.stringify(body), { status: 200 });
const PROMPT = { system: 'Rules', user: 'Data' };
const BACKUP = 'https://backup.example.com';
const TRUNCATED = [
  ['anthropic', { content: [{ type: 'text', text: 'Cut off mid' }], stop_reason: 'max_tokens' }],
  ['openai', { choices: [{ message: { content: 'Cut off mid' }, finish_reason: 'length' }] }],
];

for (const [adapter, truncated] of TRUNCATED) {
  test(`${adapter}: a reply cut off at the token limit is not accepted`, async () => {
    const result = await generateAiReading(
      { type: 'tarot', cards: [] },
      {
        fetchImpl: async (url) => (url.startsWith(BACKUP)
          ? reply({ choices: [{ message: { content: 'Whole answer' }, finish_reason: 'stop' }] })
          : reply(truncated)),
        logger: silentLogger,
        loadEndpoints: async () => [
          endpoint({ id: 'short', adapter, order: 0 }),
          endpoint({ id: 'backup', baseUrl: BACKUP, order: 1 }),
        ],
      },
    );

    assert.equal(result.text, 'Whole answer');
    assert.equal(result.providerId, 'backup');
  });
}

test('gives up on a provider that does not answer in time and tries the next', async () => {
  let aborted = false;
  const stalled = (signal) => new Promise((_resolve, reject) => {
    const never = setTimeout(() => reject(new Error('never aborted')), 1000);
    signal?.addEventListener('abort', () => {
      aborted = true;
      clearTimeout(never);
      reject(signal.reason);
    });
  });
  const result = await generateAiReading(
    { type: 'tarot', cards: [] },
    {
      timeoutMs: 20,
      fetchImpl: async (url, { signal }) => (url.startsWith(BACKUP)
        ? reply({ choices: [{ message: { content: 'Backup answer' } }] })
        : stalled(signal)),
      logger: silentLogger,
      loadEndpoints: async () => [
        endpoint({ id: 'slow', order: 0 }),
        endpoint({ id: 'backup', baseUrl: BACKUP, order: 1 }),
      ],
    },
  );

  assert.equal(aborted, true);
  assert.equal(result.providerId, 'backup');
});

// 3,200 Chinese characters at two tokens each, the most a report is asked for.
const LONGEST_REPORT_TOKENS = 6400;
const limitOf = (adapter, prompt) => {
  const { body } = buildProviderRequest(endpoint({ adapter, baseUrl: adapter === 'openai_compatible' ? BACKUP : '' }), prompt, 'sk');
  return body.max_tokens ?? body.max_completion_tokens;
};

test('every provider has room for the longest report', () => {
  for (const adapter of ['anthropic', 'openai', 'deepseek', 'openai_compatible']) {
    assert.ok(limitOf(adapter, { ...PROMPT, long: true }) > LONGEST_REPORT_TOKENS, adapter);
    assert.ok(limitOf(adapter, PROMPT) >= 4000, adapter);
  }
});

test('Claude has room to think as well, whatever the length', () => {
  assert.equal(limitOf('anthropic', PROMPT), 16000);
  assert.equal(limitOf('anthropic', { ...PROMPT, long: true }), 16000);
});

test('a long report is given more time than the others', async (t) => {
  const given = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => { given.push(ms); return new AbortController().signal; });
  const ask = (prompt) => generateAiReading(prompt, {
    fetchImpl: async () => reply({ choices: [{ message: { content: 'Good' } }] }),
    logger: silentLogger,
    loadEndpoints: async () => [endpoint()],
  });
  await ask(PROMPT);
  await ask({ ...PROMPT, long: true });
  assert.deepEqual(given, [180_000, 240_000]);
});

const REFUSED = [
  ['anthropic', { content: [{ type: 'text', text: 'I will not write this.' }], stop_reason: 'refusal' }],
  ['openai', { choices: [{ message: { content: 'Half of it' }, finish_reason: 'content_filter' }] }],
];

for (const [adapter, refused] of REFUSED) {
  test(`${adapter}: a refused or filtered reply is not accepted`, async () => {
    const result = await generateAiReading(PROMPT, {
      fetchImpl: async () => reply(refused),
      logger: silentLogger,
      loadEndpoints: async () => [endpoint({ adapter })],
    });
    assert.equal(result.ok, false);
  });
}

test('a reply the review turns down goes to the next provider', async () => {
  const result = await generateAiReading(PROMPT, {
    fetchImpl: async (url) => reply({ choices: [{ message: { content: url.startsWith(BACKUP) ? 'Good' : 'Bad' } }] }),
    logger: silentLogger,
    review: (text) => (text === 'Good' ? { ok: true, text } : { ok: false, reason: 'Too short.' }),
    loadEndpoints: async () => [endpoint({ id: 'a', order: 0 }), endpoint({ id: 'b', baseUrl: BACKUP, order: 1 })],
  });
  assert.equal(result.providerId, 'b');
});

test('a reply with an unfamiliar stop reason such as end_turn is still accepted', async () => {
  const result = await generateAiReading(PROMPT, {
    fetchImpl: async () => reply({ choices: [{ message: { content: 'Whole answer' }, finish_reason: 'end_turn' }] }),
    logger: silentLogger,
    loadEndpoints: async () => [endpoint({ id: 'gateway', adapter: 'openai' })],
  });
  assert.equal(result.text, 'Whole answer');
});

test('a refused or filtered reply is not accepted', async () => {
  for (const [adapter, body] of [
    ['anthropic', { content: [{ type: 'text', text: 'No.' }], stop_reason: 'refusal' }],
    ['openai', { choices: [{ message: { content: 'No.' }, finish_reason: 'content_filter' }] }],
  ]) {
    const result = await generateAiReading(PROMPT, {
      fetchImpl: async () => reply(body),
      logger: silentLogger,
      loadEndpoints: async () => [endpoint({ id: 'only', adapter })],
    });
    assert.equal(result.ok, false);
  }
});

test('turns DeepSeek thinking off so a report fits the time and token limits', () => {
  const deepseek = buildProviderRequest(
    endpoint({ adapter: 'deepseek', baseUrl: '', model: 'deepseek-flash' }), PROMPT, 'sk-ds',
  );
  const openai = buildProviderRequest(endpoint({ baseUrl: '' }), PROMPT, 'sk-openai');

  assert.equal(deepseek.url, 'https://api.deepseek.com/v1/chat/completions');
  assert.deepEqual(deepseek.body.thinking, { type: 'disabled' });
  assert.equal('thinking' in openai.body, false);
});

test('treats a reply DeepSeek interrupted for lack of capacity as unfinished', async () => {
  const result = await generateAiReading(PROMPT, {
    fetchImpl: async () => new Response(JSON.stringify({
      choices: [{ finish_reason: 'insufficient_system_resource', message: { content: 'Half a' } }],
    }), { status: 200 }),
    logger: silentLogger,
    loadEndpoints: async () => [endpoint({ adapter: 'deepseek' })],
  });

  assert.equal(result.ok, false);
});

test('keeps the version path a provider publishes in its base URL', () => {
  const url = (baseUrl) => buildProviderRequest(
    endpoint({ adapter: 'openai_compatible', baseUrl }), PROMPT, 'sk',
  ).url;

  assert.equal(
    url('https://generativelanguage.googleapis.com/v1beta/openai/'),
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  );
  assert.equal(url('https://api.z.ai/api/paas/v4'), 'https://api.z.ai/api/paas/v4/chat/completions');
  assert.equal(url('https://openrouter.ai/api/v1'), 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(url('https://ai.example.com'), 'https://ai.example.com/v1/chat/completions');
});

test('limits OpenAI replies with the field its current models accept', () => {
  const openai = buildProviderRequest(endpoint({ baseUrl: '' }), PROMPT, 'sk').body;
  const other = buildProviderRequest(
    endpoint({ adapter: 'openai_compatible', baseUrl: 'https://ai.example.com/v1' }), PROMPT, 'sk',
  ).body;

  // Reasoning models spend part of this before writing, hence the larger room.
  assert.equal(openai.max_completion_tokens, 16000);
  assert.equal('max_tokens' in openai, false);
  assert.equal(other.max_tokens, 5000);
  assert.equal(limitOf('openai_compatible', { ...PROMPT, long: true }), 8000);
});

test('a reply that asks for a person ends the search and is not tried again', async () => {
  let calls = 0;
  const result = await generateAiReading(PROMPT, {
    fetchImpl: async () => { calls += 1; return reply({ choices: [{ message: { content: '[[NEEDS_REVIEW]] It mentions harm.' } }] }); },
    logger: silentLogger,
    review: serverRequire('./services/deepInsightsPrompt').reviewAiReport,
    loadEndpoints: async () => [endpoint({ id: 'a', order: 0 }), endpoint({ id: 'b', baseUrl: BACKUP, order: 1 })],
  });
  assert.equal(calls, 1);
  assert.equal(result.ok, false);
  assert.equal(result.final, true);
  assert.match(result.error, /person/);
});

test('every call is reported with the tokens the provider counted', async () => {
  const seen = [];
  const anthropic = 'https://anthropic.example.com';
  await generateAiReading(PROMPT, {
    fetchImpl: async (url) => {
      if (url.startsWith(anthropic)) return reply({ content: [{ type: 'text', text: 'Cut' }], stop_reason: 'max_tokens', usage: { input_tokens: 10, output_tokens: 20 } });
      if (url.startsWith(BACKUP)) return reply({ choices: [{ message: { content: 'Good' } }], usage: { prompt_tokens: 30, completion_tokens: 40 } });
      return new Response('down', { status: 500 });
    },
    logger: silentLogger,
    recordCall: async (call) => { seen.push(call); },
    loadEndpoints: async () => [
      endpoint({ id: 'down', order: 0 }),
      endpoint({ id: 'cut', adapter: 'anthropic', baseUrl: anthropic, order: 1 }),
      endpoint({ id: 'good', baseUrl: BACKUP, order: 2 }),
    ],
  });
  assert.deepEqual(seen, [
    { providerId: 'down', model: 'test-model', outcome: 'failed', inputTokens: null, outputTokens: null },
    { providerId: 'cut', model: 'test-model', outcome: 'unusable', inputTokens: 10, outputTokens: 20 },
    { providerId: 'good', model: 'test-model', outcome: 'used', inputTokens: 30, outputTokens: 40 },
  ]);
});

test('a call that cannot be recorded still gives its text', async () => {
  const result = await generateAiReading(PROMPT, {
    fetchImpl: async () => reply({ choices: [{ message: { content: 'Good' } }] }),
    logger: silentLogger,
    recordCall: async () => { throw new Error('database away'); },
    loadEndpoints: async () => [endpoint()],
  });
  assert.equal(result.text, 'Good');
});
