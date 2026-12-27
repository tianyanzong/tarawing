/** server/app.js — assembles the Express app. Booting lives in server.js. */
'use strict';
const express = require('express');
const cors = require('cors');
const { httpLogger } = require('./utils/logger');
const { dtoResponse } = require('./utils/dto');
const { errorHandler } = require('./utils/http');
const routes = require('./routes');
const { countRequests } = require('./middlewares/requestStats');
const { rejectNul } = require('./middlewares/rejectNul');
const { trustedProxyHops } = require('./utils/proxy');

// Browsers ignore the transport header on plain HTTP, so it is safe everywhere.
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=15552000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(countRequests);
  app.use((_req, res, next) => { res.set(SECURITY_HEADERS); next(); });
  // `req.ip` (sign-in limits, page-view codes) must be the visitor, not the proxy.
  app.set('trust proxy', trustedProxyHops(process.env.TRUST_PROXY));
  app.use(cors({ origin: process.env.ALLOWED_ORIGIN || '*', credentials: true }));
  // A new QR image is sent as a data URL with the settings, and templates and
  // articles are long, so admin routes take more than public ones. A body that
  // is already parsed is not parsed again by the second reader.
  // Stripe signs the exact bytes it sends, so its webhook is read raw, before any JSON parser.
  app.use('/api/stripe/webhook', express.raw({ type: '*/*', limit: '1mb' }));
  app.use('/api/admin', express.json({ limit: '3mb' }));
  app.use(express.json({ limit: '100kb' }));
  app.use(httpLogger);
  app.use(dtoResponse);
  app.use(rejectNul);

  app.use(routes);

  app.use((req, res) => res.status(404).json({ error: `No route for ${req.method} ${req.path}` }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
