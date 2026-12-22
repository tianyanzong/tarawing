'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');
const { buildNoticeEmail } = serverRequire('./services/mailService');
const {
  seededEmailTemplates,
  withMissingSystemEmails,
} = serverRequire('./data/defaultTemplates');
const { trialReminderDays } = serverRequire('./domain/membership');

const smtp = { fromName: 'Tarawing', fromEmail: 'hello@example.com', publicSiteUrl: 'https://example.com' };
const variables = {
  level: 'Advanced',
  ends_on: '2026-12-28',
  plan_summary: 'Advanced: $8.99 a month',
  membership_url: 'https://example.com/membership',
};

test('a notice uses the built-in words until an admin enables a template of its kind', () => {
  const mail = buildNoticeEmail(smtp, 'a@b.test', 'trial_reminder', variables, null);
  assert.equal(mail.subject, 'Your Tarawing trial ends soon');
  assert.match(mail.text, /Your Advanced trial ends on 2026-12-28/);
  assert.match(mail.text, /Advanced: \$8\.99 a month/);

  const custom = {
    status: 'enabled', subject: 'Keep {{level}}', body: 'Last day {{ends_on}} {{membership_url}}',
  };
  const edited = buildNoticeEmail(smtp, 'a@b.test', 'trial_reminder', variables, custom);
  assert.equal(edited.subject, 'Keep Advanced');
  assert.equal(edited.text, 'Last day 2026-12-28 https://example.com/membership');

  const off = buildNoticeEmail(smtp, 'a@b.test', 'trial_reminder', variables, { ...custom, status: 'disabled' });
  assert.equal(off.subject, 'Your Tarawing trial ends soon');
});

test('a site saved before these emails existed gets them, and keeps what it had', () => {
  const at = '2026-12-22T00:00:00.000Z';
  const mine = {
    id: 'eml_mine', kind: 'report_ready', status: 'enabled', subject: 'S', body: 'B', name: 'Mine',
  };
  const next = withMissingSystemEmails([mine], at);
  assert.equal(next[0], mine, 'an existing template is left alone');
  const kinds = next.map((template) => template.kind);
  for (const kind of ['membership_reminder', 'trial_reminder', 'membership_ended', 'trial_ended']) {
    assert.ok(kinds.includes(kind), kind);
  }
  assert.equal(kinds.filter((kind) => kind === 'report_ready').length, 1, 'no second report-ready template');
  assert.equal(withMissingSystemEmails(seededEmailTemplates(at), at).length, seededEmailTemplates(at).length);
});

test('a trial is told it is ending late enough to matter', () => {
  assert.equal(trialReminderDays(7), 2);
  assert.equal(trialReminderDays(14), 4);
  assert.equal(trialReminderDays(1), 1);
  assert.equal(trialReminderDays(2), 1);
});
