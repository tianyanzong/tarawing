'use strict';
// What of the site settings each reader may see: visitors, admins and the audit log.
// A stored secret is only ever shown as whether it is set.

const PUBLIC_SETTING_KEYS = [
  'siteName',
  'tagline',
  'supportEmail',
  'donationEnabled',
  'donationMessage',
];
const DEFAULT_SMTP = {
  enabled: false,
  host: '',
  port: 587,
  secure: false,
  username: '',
  fromName: 'Tarawing',
  fromEmail: '',
  replyTo: '',
  publicSiteUrl: 'http://localhost:3300',
};

function sanitizeAiEndpointsForAdmin(endpoints) {
  if (!Array.isArray(endpoints)) return [];
  return endpoints.map((endpoint) => ({
    id: endpoint.id,
    name: endpoint.name,
    adapter: endpoint.adapter,
    model: endpoint.model,
    baseUrl: endpoint.baseUrl || '',
    enabled: endpoint.enabled !== false,
    order: Number.isInteger(endpoint.order) ? endpoint.order : 0,
    hasApiKey: !!endpoint.apiKeyEncrypted,
  }));
}

function sanitizeSmtpForAdmin(smtp = {}) {
  return {
    enabled: smtp.enabled === true,
    host: smtp.host || '',
    port: Number(smtp.port || DEFAULT_SMTP.port),
    secure: smtp.secure === true,
    username: smtp.username || '',
    fromName: smtp.fromName || DEFAULT_SMTP.fromName,
    fromEmail: smtp.fromEmail || '',
    replyTo: smtp.replyTo || '',
    publicSiteUrl: smtp.publicSiteUrl || DEFAULT_SMTP.publicSiteUrl,
    hasPassword: !!smtp.passwordEncrypted,
  };
}

function settingsForAdmin(settings = {}) {
  // Kept by the seed for itself; a save that sends it back is refused.
  const { templateSeedVersion: _templates, priceSeedVersion: _prices, ...shown } = settings;
  return {
    ...shown,
    requireEmailVerification: settings.requireEmailVerification === true,
    aiMechanism: {
      autoGenerateOnPayment: settings.aiMechanism?.autoGenerateOnPayment !== false,
      endpoints: sanitizeAiEndpointsForAdmin(settings.aiMechanism?.endpoints),
    },
    paymentMethods: Array.isArray(settings.paymentMethods) ? settings.paymentMethods : [],
    smtp: sanitizeSmtpForAdmin(settings.smtp),
    emailTemplates: Array.isArray(settings.emailTemplates) ? settings.emailTemplates : [],
    pdfTemplates: Array.isArray(settings.pdfTemplates) ? settings.pdfTemplates : [],
    freeformTemplates: Array.isArray(settings.freeformTemplates) ? settings.freeformTemplates : [],
    notificationTemplates: Array.isArray(settings.notificationTemplates) ? settings.notificationTemplates : [],
  };
}

function publicSettings(settings = {}) {
  return Object.fromEntries(
    PUBLIC_SETTING_KEYS
      .filter((key) => settings[key] !== undefined)
      .map((key) => [key, settings[key]]),
  );
}

function publicPaymentMethods(settings = {}) {
  if (!Array.isArray(settings.paymentMethods)) return [];
  return settings.paymentMethods
    .filter((method) => method?.enabled && typeof method.qrImage === 'string' && method.qrImage)
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((method) => ({
      id: method.id,
      name: method.name,
      qrImage: method.qrImage,
      order: method.order || 0,
    }));
}

function auditSettings(settings = {}) {
  return {
    siteName: settings.siteName,
    pricing: settings.pricing,
    aiMechanism: {
      autoGenerateOnPayment: settings.aiMechanism?.autoGenerateOnPayment !== false,
      endpoints: sanitizeAiEndpointsForAdmin(settings.aiMechanism?.endpoints),
    },
    paymentMethods: Array.isArray(settings.paymentMethods)
      ? settings.paymentMethods.map((method) => ({
        id: method.id,
        name: method.name,
        enabled: method.enabled,
        order: method.order,
      }))
      : [],
    smtp: settings.smtp ? {
      enabled: settings.smtp.enabled === true,
      host: settings.smtp.host || '',
      port: Number(settings.smtp.port || DEFAULT_SMTP.port),
      secure: settings.smtp.secure === true,
      username: settings.smtp.username || '',
      fromEmail: settings.smtp.fromEmail || '',
      hasPassword: !!settings.smtp.passwordEncrypted,
    } : null,
    emailTemplates: Array.isArray(settings.emailTemplates)
      ? settings.emailTemplates.map((template) => ({
        id: template.id,
        name: template.name,
        kind: template.kind,
        status: template.status,
      }))
      : [],
    pdfTemplates: Array.isArray(settings.pdfTemplates)
      ? settings.pdfTemplates.map((template) => ({
        id: template.id,
        name: template.name,
        kind: template.kind,
        status: template.status,
      }))
      : [],
    freeformTemplates: Array.isArray(settings.freeformTemplates)
      ? settings.freeformTemplates.map((template) => ({
        id: template.id,
        name: template.name,
      }))
      : [],
    // The words too: customers read them as said by the site.
    notificationTemplates: Array.isArray(settings.notificationTemplates)
      ? settings.notificationTemplates.map(({ kind, title, message }) => ({ kind, title, message }))
      : [],
  };
}

module.exports = {
  auditSettings,
  DEFAULT_SMTP,
  publicPaymentMethods,
  publicSettings,
  sanitizeAiEndpointsForAdmin,
  sanitizeSmtpForAdmin,
  settingsForAdmin,
};
