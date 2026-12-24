'use strict';
// Puts an admin's changes into the stored settings: a secret that was not typed again is
// kept, unless it would then be sent somewhere new.
const { encryptSecret } = require('./secretBox');
const { DEFAULT_SMTP } = require('./settingsViews');

/**
 * What a stored secret may not be sent to without being typed again: someone who
 * can edit settings but never sees the secret could otherwise collect it.
 */
function movedAiEndpoints(incoming = [], existing = []) {
  const existingById = new Map(existing.map((endpoint) => [endpoint?.id, endpoint]));
  return incoming.filter((endpoint) => {
    const previous = existingById.get(endpoint.id);
    return !!previous?.apiKeyEncrypted
      && !endpoint.apiKey?.trim()
      && (previous.adapter !== endpoint.adapter || (previous.baseUrl || '') !== (endpoint.baseUrl || ''));
  });
}

function smtpServerMoved(incoming = {}, existing = {}) {
  return !!existing.passwordEncrypted
    && !incoming.password?.trim()
    && (String(incoming.host || '') !== (existing.host || '')
      || Number(incoming.port || DEFAULT_SMTP.port) !== Number(existing.port || DEFAULT_SMTP.port)
      || (incoming.secure === true) !== (existing.secure === true));
}

function mergeAiEndpoints(incoming, existing = []) {
  if (!Array.isArray(incoming)) return [];
  const existingById = new Map(
    existing.filter((endpoint) => endpoint && endpoint.id).map((endpoint) => [endpoint.id, endpoint]),
  );

  return incoming.map((endpoint, index) => {
    const previous = existingById.get(endpoint.id);
    const replacementKey = typeof endpoint.apiKey === 'string' ? endpoint.apiKey.trim() : '';
    const apiKeyEncrypted = replacementKey
      ? encryptSecret(replacementKey)
      : (previous?.apiKeyEncrypted || '');

    return {
      id: endpoint.id,
      name: endpoint.name,
      adapter: endpoint.adapter,
      model: endpoint.model,
      baseUrl: endpoint.baseUrl || '',
      enabled: endpoint.enabled !== false,
      order: Number.isInteger(endpoint.order) ? endpoint.order : index,
      apiKeyEncrypted,
    };
  });
}

function mergeSmtpSettings(incoming = {}, existing = {}) {
  const replacementPassword = typeof incoming.password === 'string' ? incoming.password.trim() : '';
  return {
    enabled: incoming.enabled === true,
    host: String(incoming.host || ''),
    port: Number(incoming.port || DEFAULT_SMTP.port),
    secure: incoming.secure === true,
    username: String(incoming.username || ''),
    passwordEncrypted: replacementPassword
      ? encryptSecret(replacementPassword)
      : (existing.passwordEncrypted || ''),
    fromName: String(incoming.fromName || DEFAULT_SMTP.fromName),
    fromEmail: String(incoming.fromEmail || ''),
    replyTo: String(incoming.replyTo || ''),
    publicSiteUrl: String(incoming.publicSiteUrl || DEFAULT_SMTP.publicSiteUrl),
  };
}

module.exports = {
  mergeAiEndpoints,
  mergeSmtpSettings,
  movedAiEndpoints,
  smtpServerMoved,
};
