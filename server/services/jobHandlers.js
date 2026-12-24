'use strict';
// Every kind of queued work and who does it.
const { deepInsightsHandler } = require('./deepInsightsService');
const { followUpHandler } = require('./followUpService');
const { emailHandler } = require('./mailJobs');

const handlers = { email: emailHandler, deep_insights: deepInsightsHandler, follow_up: followUpHandler };

// Apart, so that slow AI replies never hold up an email.
const lanes = [{ kinds: ['email'], width: 2 }, { kinds: ['deep_insights', 'follow_up'], width: 2 }];

module.exports = { handlers, lanes };
