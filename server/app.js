/** server/app.js — assembles the Express app. Booting lives in server.js. */
'use strict';
const express = require('express');
const cors = require('cors');
const { httpLogger } = require('./utils/logger');
const { dtoResponse } = require('./utils/dto');
const { errorHandler } = require('./utils/http');
const routes = require('./routes');

function createApp() {
  const app = express();
  app.use(cors({ origin: process.env.ALLOWED_ORIGIN || '*', credentials: true }));
  // QR images are stored as validated data URLs in settings, so settings saves
  // need more room than normal JSON routes while remaining bounded.
  app.use(express.json({ limit: '3mb' }));
  app.use(httpLogger);
  app.use(dtoResponse);

  app.use(routes);

  app.use((req, res) => res.status(404).json({ error: `No route for ${req.method} ${req.path}` }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
