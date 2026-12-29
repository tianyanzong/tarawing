'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { NOTICES, noticeText, unknownPlaceholders } = serverRequire('./domain/notices');
const { S } = serverRequire('./schemas');

const at = '2026-12-29T00:00:00.000Z';

test('every built-in notice uses only the placeholders it is given', () => {
  assert.ok(Object.keys(NOTICES).length > 15);
  for (const [kind, notice] of Object.entries(NOTICES)) {
    assert.ok(notice.type && notice.title && notice.message, kind);
    assert.deepEqual(unknownPlaceholders(kind, notice), [], kind);
  }
});

test('a notice is worded by the admin when there is a text of its kind, otherwise by the built-in one', () => {
  const variables = { order: 'TW-1', reason: 'Reason: wrong amount' };
  assert.deepEqual(noticeText('payment_rejected', variables, []), {
    type: 'payment', title: 'Payment not verified',
    message: 'Your payment for order TW-1 could not be verified. Reason: wrong amount Please check the payment details and try again.',
  });
  const own = [{ kind: 'payment_rejected', title: 'About {{order}}', message: 'Look again. {{reason}}', updatedAt: at }];
  assert.deepEqual(noticeText('payment_rejected', variables, own), {
    type: 'payment', title: 'About TW-1', message: 'Look again. Reason: wrong amount',
  });
  assert.equal(noticeText('report_ready', { report: 'Detailed report' }, own).message, 'Your Detailed report is ready.');
});

test('a value that is missing leaves no gap, and a value is never read as a template', () => {
  const { message } = noticeText('payment_rejected', { order: 'TW-1', reason: '' }, []);
  assert.equal(message, 'Your payment for order TW-1 could not be verified. Please check the payment details and try again.');
  assert.match(noticeText('payment_rejected', { order: 'TW-1', reason: '{{order}}' }, []).message, /\{\{order\}\}/);
});

test('a kind that does not exist is a mistake in the code', () => {
  assert.throws(() => noticeText('nothing', {}, []), /nothing/);
  assert.throws(() => noticeText('constructor', {}, []), /constructor/);
});

test('a saved notice text names a known event once and only placeholders the event has', () => {
  const save = (notificationTemplates) => S.siteSettings.safeParse({ notificationTemplates });
  const good = { kind: 'report_ready', title: 'Ready', message: 'Your {{ report }} is ready.', updatedAt: at };
  assert.equal(save([good]).success, true);
  assert.equal(save([good, good]).success, false);
  assert.equal(save([{ ...good, kind: 'nothing' }]).success, false);
  assert.equal(save([{ ...good, message: '   ' }]).success, false);
  const typo = save([{ ...good, message: 'Your {{reprot}} is ready.' }]);
  assert.equal(typo.success, false);
  assert.match(typo.error.issues[0].message, /\{\{reprot\}\}/);
});

test('only the notification service writes a notice, so every one has a text an admin can change', () => {
  const root = path.join(__dirname, '..', '..', 'server', 'services');
  const writers = fs.readdirSync(root).filter((file) => /insertNotification/.test(fs.readFileSync(path.join(root, file), 'utf8')));
  assert.deepEqual(writers, ['notificationService.js']);
});
