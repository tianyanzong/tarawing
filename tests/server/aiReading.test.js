'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.SETTINGS_ENCRYPTION_KEY = 'test-settings-encryption-key';

const {
  buildProviderRequest,
  generateAiReading,
} = serverRequire('./services/aiReading');
const { encryptSecret } = serverRequire('./services/settingsSecurity');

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
    'Prompt',
    'sk-anthropic',
  );
  const custom = buildProviderRequest(
    endpoint({
      adapter: 'openai_compatible',
      baseUrl: 'https://ai.example.com/v1',
      model: 'custom-model',
    }),
    'Prompt',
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

test('uses an explicit stored prompt instead of rebuilding it from reading data', async () => {
  let requestBody;
  const result = await generateAiReading(
    {
      type: 'tarot',
      question: 'Original question',
      cards: [],
      prompt: 'Use this stored admin prompt verbatim.',
    },
    {
      fetchImpl: async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return new Response(JSON.stringify({
          choices: [{ message: { content: 'Prompt-specific answer' } }],
        }), { status: 200 });
      },
      logger: silentLogger,
      loadEndpoints: async () => [endpoint({ id: 'prompt-provider' })],
    },
  );

  assert.equal(result.ok, true);
  assert.equal(requestBody.messages[0].content, 'Use this stored admin prompt verbatim.');
});

const reply = (body) => new Response(JSON.stringify(body), { status: 200 });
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

test('allows enough output for a 900-word report', () => {
  for (const adapter of ['anthropic', 'openai']) {
    const request = buildProviderRequest(endpoint({ adapter }), 'Prompt', 'sk');
    assert.equal(request.body.max_tokens, 4000);
  }
});
