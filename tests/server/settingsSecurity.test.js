'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.SETTINGS_ENCRYPTION_KEY = 'test-settings-encryption-key';

const { decryptSecret, encryptSecret } = serverRequire('./services/secretBox');
const { mergeAiEndpoints, mergeSmtpSettings } = serverRequire('./services/settingsMerge');
const {
  auditSettings, publicPaymentMethods, publicSettings, sanitizeAiEndpointsForAdmin, sanitizeSmtpForAdmin,
} = serverRequire('./services/settingsViews');
const { assertCanDeleteEnabledTemplates, normalizeEnabledTemplates } = serverRequire('./services/templateRules');

test('allows multiple templates per event but keeps only the newest enabled', () => {
  const normalized = normalizeEnabledTemplates([
    {
      id: 'old',
      kind: 'password_reset',
      status: 'enabled',
      name: 'Old reset',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'new',
      kind: 'password_reset',
      status: 'enabled',
      name: 'New reset',
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    },
  ]);

  assert.equal(normalized.find((template) => template.id === 'old').status, 'disabled');
  assert.equal(normalized.find((template) => template.id === 'new').status, 'enabled');
});

test('requires another enabled template before deleting the active one', () => {
  const current = [{
    id: 'active',
    kind: 'password_reset',
    status: 'enabled',
    name: 'Active reset',
  }];

  assert.throws(
    () => assertCanDeleteEnabledTemplates(current, [], 'email'),
    /Enable another email template/,
  );
  assert.doesNotThrow(() => assertCanDeleteEnabledTemplates(current, [{
    id: 'replacement',
    kind: 'password_reset',
    status: 'enabled',
    name: 'Replacement reset',
  }], 'email'));
});

test('encrypts and decrypts an API key without retaining plaintext', () => {
  const encrypted = encryptSecret('sk-test-secret');

  assert.match(encrypted, /^enc:v1:/);
  assert.equal(encrypted.includes('sk-test-secret'), false);
  assert.equal(decryptSecret(encrypted), 'sk-test-secret');
  assert.notEqual(encryptSecret('sk-test-secret'), encrypted);
});

test('rejects tampered encrypted secrets', () => {
  const encrypted = encryptSecret('sk-test-secret');
  const tampered = `${encrypted.slice(0, -1)}${encrypted.endsWith('a') ? 'b' : 'a'}`;

  assert.throws(() => decryptSecret(tampered), /could not be decrypted/i);
});

test('sanitizes endpoints and preserves existing keys when replacement is blank', () => {
  const existing = [{
    id: 'aip_1',
    name: 'OpenAI',
    adapter: 'openai',
    model: 'gpt-4.1-mini',
    enabled: true,
    order: 0,
    apiKeyEncrypted: encryptSecret('sk-old'),
  }];

  const merged = mergeAiEndpoints([{
    id: 'aip_1',
    name: 'OpenAI primary',
    adapter: 'openai',
    model: 'gpt-4.1',
    enabled: true,
    order: 0,
  }], existing);

  assert.equal(decryptSecret(merged[0].apiKeyEncrypted), 'sk-old');
  assert.equal(merged[0].name, 'OpenAI primary');

  const sanitized = sanitizeAiEndpointsForAdmin(merged);
  assert.equal(sanitized[0].hasApiKey, true);
  assert.equal('apiKeyEncrypted' in sanitized[0], false);
  assert.equal('apiKey' in sanitized[0], false);
});

test('replaces an existing key only when a non-empty apiKey is supplied', () => {
  const existing = [{
    id: 'aip_1',
    name: 'DeepSeek',
    adapter: 'deepseek',
    model: 'deepseek-chat',
    enabled: true,
    order: 0,
    apiKeyEncrypted: encryptSecret('sk-old'),
  }];

  const merged = mergeAiEndpoints([{
    id: 'aip_1',
    name: 'DeepSeek',
    adapter: 'deepseek',
    model: 'deepseek-chat',
    enabled: true,
    order: 0,
    apiKey: 'sk-new',
  }], existing);

  assert.equal(decryptSecret(merged[0].apiKeyEncrypted), 'sk-new');
});

test('public settings omit AI credentials, pricing, and payment records', () => {
  const result = publicSettings({
    siteName: 'Tarawing',
    tagline: 'Tagline',
    supportEmail: 'support@tarawing.app',
    donationEnabled: true,
    donationMessage: 'Support us',
    pricing: { tarot: { detail: 100 } },
    aiMechanism: { endpoints: [{ apiKeyEncrypted: 'enc:v1:secret' }] },
    paymentMethods: [{ id: 'pm_1', qrImage: 'data:image/png;base64,secret' }],
  });

  assert.deepEqual(result, {
    siteName: 'Tarawing',
    tagline: 'Tagline',
    supportEmail: 'support@tarawing.app',
    donationEnabled: true,
    donationMessage: 'Support us',
  });
});

test('publishes only enabled QR methods and redacts audit settings', () => {
  const settings = {
    siteName: 'Tarawing',
    pricing: { tarot: { detail: 100 } },
    aiMechanism: {
      autoGenerateOnPayment: true,
      endpoints: [{
        id: 'aip_1',
        name: 'OpenAI',
        adapter: 'openai',
        model: 'gpt',
        enabled: true,
        order: 0,
        apiKeyEncrypted: encryptSecret('sk-secret'),
      }],
    },
    paymentMethods: [
      {
        id: 'pm_paypal',
        name: 'PayPal',
        enabled: true,
        order: 0,
        qrImage: 'data:image/png;base64,iVBORw0KGgo=',
      },
      {
        id: 'pm_hidden',
        name: 'Hidden',
        enabled: false,
        order: 1,
        qrImage: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ],
  };

  assert.deepEqual(publicPaymentMethods(settings).map((method) => method.id), ['pm_paypal']);
  const audit = auditSettings(settings);
  assert.equal(JSON.stringify(audit).includes('sk-secret'), false);
  assert.equal(JSON.stringify(audit).includes('data:image'), false);
  assert.equal(audit.paymentMethods[0].name, 'PayPal');
});

test('preserves and redacts the SMTP password', () => {
  const existing = {
    enabled: true,
    host: 'smtp.example.com',
    port: 587,
    secure: false,
    username: 'mailer',
    fromName: 'Tarawing',
    fromEmail: 'hello@tarawing.app',
    replyTo: '',
    publicSiteUrl: 'https://tarawing.app',
    passwordEncrypted: encryptSecret('smtp-old-password'),
  };
  const merged = mergeSmtpSettings({
    enabled: true,
    host: 'smtp.example.com',
    port: 465,
    secure: true,
    username: 'mailer',
    fromName: 'Tarawing',
    fromEmail: 'hello@tarawing.app',
    replyTo: 'support@tarawing.app',
    publicSiteUrl: 'https://tarawing.app',
  }, existing);

  assert.equal(decryptSecret(merged.passwordEncrypted), 'smtp-old-password');
  const sanitized = sanitizeSmtpForAdmin(merged);
  assert.equal(sanitized.hasPassword, true);
  assert.equal('passwordEncrypted' in sanitized, false);
  assert.equal('password' in sanitized, false);

  const audit = auditSettings({ smtp: merged });
  assert.equal(JSON.stringify(audit).includes('smtp-old-password'), false);
  assert.equal(JSON.stringify(audit).includes('enc:v1:'), false);
});
