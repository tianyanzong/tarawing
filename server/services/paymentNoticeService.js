// Emails about payments and drafts. Nothing waits for them: with SMTP off or
// failing, the admin overview and the reading page still show the same facts.
'use strict';
const { logger } = require('../utils/logger');
const { queueEmail } = require('./mailJobs');

/** To the address set in Admin > Settings > General, when there is one. */
const emailAdmin = (database, { subject, lines, path }) => queueEmail(database, { type: 'admin', subject, lines, path });

const emailCustomer = (database, userId, { subject, lines, path }) => queueEmail(
  database, { type: 'customer', subject, lines, path }, { userId },
);

/** An email worded by the template of this kind in Admin > Settings, else by the built-in text. */
const emailCustomerFromTemplate = (database, userId, notice, variables, path) => queueEmail(
  database, { type: 'customer_template', notice, variables, path }, { userId },
);

/** What was done stands even if its email cannot be stored. */
function inBackground(queued) {
  queued.catch((err) => logger.error('Notice email could not be queued', { err }));
}

module.exports = { emailAdmin, emailCustomer, emailCustomerFromTemplate, inBackground };
