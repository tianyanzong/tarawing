import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_report', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-12-01T00:00:00.000Z' };
const ADMIN = { id: 'adm_report', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
const QR = 'data:image/png;base64,iVBORw0KGgo=';

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});

const NO_DEEP = {
  ordered: false, paid: false, ready: false, pending: false, submitted: false,
  report: null, orderId: null, orderStatus: null, reference: null, reviewNote: null,
};
const view = (patch: Record<string, unknown> = {}) => ({
  id: 'rd_report', type: 'holy_triangle', category: 'spreads', question: 'What now?', status: 'new',
  createdAt: '2026-12-01T00:00:00.000Z', owned: true, resultBasic: { deck: 'tarot', cards: [] },
  simpleReport: null, detailedUnlocked: false, detailedReport: null, deepInsights: NO_DEEP,
  pricing: {
    deepInsightsCents: 599, listCents: 599, discountPercent: 0, level: 'normal',
    detailCents: 299, detailFree: true, detailFreeUntil: '2027-01-01T00:00:00.000Z',
  },
  ...patch,
});

async function mockReading(page: Page, current: () => unknown) {
  await page.route('**/api/readings/rd_report', (route) => json(route, current()));
  await page.route('**/api/settings', (route) => json(route, { donationEnabled: true, donationMessage: 'Chip in if this helped.' }));
  await page.route('**/api/payment-methods', (route) => json(route, [{ id: 'pm_1', name: 'PayID', qrImage: QR, order: 0 }]));
}

async function signedIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
  await page.route('**/api/auth/me', (route) => json(route, USER));
}

test('opening a saved reading asks for it once', async ({ page }) => {
  let asked = 0;
  await signedIn(page);
  await mockReading(page, () => { asked += 1; return view({ mine: true, simpleReport: 'Saved before.' }); });
  await page.goto('/readings/rd_report');
  await expect(page.getByText('Saved before.')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(asked).toBe(1);
});

test('the free report appears without being asked for', async ({ page }) => {
  let asked = 0;
  await mockReading(page, () => view());
  await page.route('**/api/readings/rd_report/simple-report', (route) => {
    asked += 1;
    return json(route, { simpleReport: 'THE BIG PICTURE\nShown straight away.', saved: false });
  });

  await page.route('**/api/readings/rd_report/detail-preview', (route) => json(route, {
    preview: 'IN SHORT\nOnly the first part.',
    previewDoc: { version: 1, sections: [{ heading: 'In short', blocks: [{ type: 'paragraph', text: 'Only the first part.' }] }] },
    hiddenSections: 4,
  }));

  await page.goto('/readings/rd_report');

  await expect(page.getByText('Shown straight away.')).toBeVisible();
  await expect(page.getByText(/read the whole detailed report/)).toBeVisible();
  // A visitor gets the first section of the detailed report, and is told how much more there is.
  await expect(page.getByText('Only the first part.')).toBeVisible();
  await expect(page.getByText(/4 more sections are in the full report/)).toBeVisible();
  expect(asked).toBe(1);
});

for (const { days, offer } of [
  { days: 7, offer: 'read the whole detailed report (free for your first 7 days)' },
  { days: 1, offer: 'read the whole detailed report (free for your first day)' },
  { days: 0, offer: 'read the whole detailed report' },
]) {
  test(`a visitor is told the free days that are set: ${days}`, async ({ page }) => {
    await mockReading(page, () => view({
      simpleReport: 'Simple.', pricing: { deepInsightsCents: 2900, detailFreeDays: days },
    }));
    await page.route('**/api/readings/rd_report/detail-preview', (route) => json(route, { error: 'Not needed here.' }, 503));
    await page.goto('/readings/rd_report');
    await expect(page.getByText(/read the whole detailed report/))
      .toHaveText(`Sign in to save this report and ${offer}. A personal Deep Insights report is $29.00.`);
  });
}

test('after the free days the detailed report is bought, by card or by QR code', async ({ page }) => {
  let sentOrder: unknown;
  await signedIn(page);
  await mockReading(page, () => view({
    simpleReport: 'Simple.',
    pricing: {
      deepInsightsCents: 599, listCents: 599, discountPercent: 0, level: 'normal',
      detailCents: 299, detailFree: false, detailFreeUntil: '2026-12-02T00:00:00.000Z',
    },
  }));
  await page.route('**/api/pricing', (route) => json(route, { membership: {}, cardPayments: true }));
  await page.route('**/api/readings/rd_report/detail', (route) => json(route, {
    error: 'The free days for detailed reports are over. Buy this report to read it.', details: { code: 'PAYMENT_REQUIRED' },
  }, 402));
  await page.route('**/api/orders', (route) => {
    sentOrder = route.request().postDataJSON();
    return json(route, { id: 'ord_d', amountCents: 299, reference: 'TW-DETAIL01', status: 'pending' });
  });
  await page.route('**/api/orders/ord_d/checkout', (route) => json(route, { url: 'https://checkout.stripe.test/cs_1' }));
  await page.route('https://checkout.stripe.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Stripe page</h1>' }));

  await page.goto('/readings/rd_report');
  await page.getByRole('button', { name: 'Get the Detailed Report ($2.99)' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('TW-DETAIL01')).toBeVisible();
  await expect(dialog.getByText('$2.99')).toBeVisible();
  expect(sentOrder).toEqual({ readingId: 'rd_report', tier: 'detail' });
  // The QR code stays an option, and the card goes to Stripe's page.
  await expect(dialog.getByAltText('PayID QR code')).toBeVisible();
  await dialog.getByRole('button', { name: 'Pay by card' }).click();
  await expect(page.getByRole('heading', { name: 'Stripe page' })).toBeVisible();
});

test('a card page that cannot open says why, and the note is gone when the dialog opens again', async ({ page }) => {
  await signedIn(page);
  await mockReading(page, () => view({ simpleReport: 'Simple.' }));
  await page.route('**/api/pricing', (route) => json(route, { membership: {}, cardPayments: true }));
  await page.route('**/api/orders', (route) => json(route, { id: 'ord_e', amountCents: 599, reference: 'TW-CARDERR1', status: 'pending' }));
  await page.route('**/api/orders/ord_e/checkout', (route) => json(route, { error: 'A card payment for this order is being confirmed.' }, 409));

  await page.goto('/readings/rd_report');
  const buy = page.getByRole('button', { name: /\$5\.99/ });
  await buy.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Pay by card' }).click();
  await expect(dialog.getByText('A card payment for this order is being confirmed.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await buy.click();
  await expect(dialog.getByText('TW-CARDERR1')).toBeVisible();
  await expect(dialog.getByText('A card payment for this order is being confirmed.')).toHaveCount(0);
});

test('without Stripe there is no card button', async ({ page }) => {
  await signedIn(page);
  await mockReading(page, () => view({ simpleReport: 'Simple.' }));
  await page.route('**/api/pricing', (route) => json(route, { membership: {}, cardPayments: false }));
  await page.route('**/api/orders', (route) => json(route, { id: 'ord_1', amountCents: 599, reference: 'TW-AB12CD34', status: 'pending' }));
  await page.goto('/readings/rd_report');
  await page.getByRole('button', { name: 'Get Deep Insights Report ($5.99)' }).click();
  await expect(page.getByRole('dialog').getByText('TW-AB12CD34')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pay by card' })).toHaveCount(0);
});

test('the detailed report is free and asks for a donation beside it', async ({ page }) => {
  let opened = false;
  const current = () => view({
    simpleReport: 'Simple.',
    ...(opened ? { status: 'detail_unpaid', detailedUnlocked: true, detailedReport: 'The whole detailed report.' } : {}),
  });
  await signedIn(page);
  await mockReading(page, current);
  await page.route('**/api/readings/rd_report/detail', (route) => { opened = true; return json(route, current()); });

  await page.goto('/readings/rd_report');
  await page.getByRole('button', { name: 'View Detailed Report (free)' }).click();

  await expect(page.getByText('The whole detailed report.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Chip in if this helped.')).toBeVisible();
  await page.getByRole('button', { name: 'Make a donation' }).click();
  await expect(page.getByAltText('PayID QR code')).toBeVisible();
});

test('Deep Insights is bought once, with a reference to write on the payment', async ({ page }) => {
  let sent: unknown;
  let submitted = false;
  await signedIn(page);
  await mockReading(page, () => view({
    simpleReport: 'Simple.',
    deepInsights: submitted
      ? { ...NO_DEEP, ordered: true, submitted: true, orderStatus: 'deep_insights_tobepaid', reference: 'TW-AB12CD34' }
      : NO_DEEP,
  }));
  await page.route('**/api/orders', (route) => json(route, { id: 'ord_1', amountCents: 599, reference: 'TW-AB12CD34' }));
  await page.route('**/api/orders/ord_1/submit-payment', (route) => {
    sent = route.request().postDataJSON();
    submitted = true;
    return json(route, { id: 'ord_1' });
  });

  await page.goto('/readings/rd_report');
  await page.getByRole('button', { name: 'Get Deep Insights Report ($5.99)' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('TW-AB12CD34')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Skip/ })).toHaveCount(0);
  await dialog.getByLabel(/transaction number/).fill('BANK-42');
  await dialog.getByRole('button', { name: /submit/ }).click();

  await expect(page.getByText(/Payment submitted for order TW-AB12CD34/)).toBeVisible();
  expect(sent).toEqual({ paymentMethodId: 'pm_1', paymentReference: 'BANK-42' });
});

test('a rejected payment says why', async ({ page }) => {
  await signedIn(page);
  await mockReading(page, () => view({
    simpleReport: 'Simple.',
    deepInsights: { ...NO_DEEP, ordered: true, orderStatus: 'failed', reference: 'TW-AB12CD34', reviewNote: 'Amount did not match' },
  }));
  await page.goto('/readings/rd_report');
  await expect(page.getByText(/TW-AB12CD34\. Reason: Amount did not match\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit payment again ($5.99)' })).toBeVisible();
});

test('a reading can be deleted from the dashboard after confirming', async ({ page }) => {
  let deleted = 0;
  await signedIn(page);
  await page.route(/\/api\/readings(\?.*)?$/, (route) => json(route, {
    items: [{ id: 'rd_report', type: 'holy_triangle', category: 'spreads', question: 'Mine', status: 'detail_unpaid', createdAt: '2026-12-01T00:00:00.000Z' }],
    nextCursor: null,
  }));
  await page.route('**/api/readings/rd_report', (route) => { deleted += 1; return json(route, { deleted: true }); });

  await page.goto('/dashboard');
  await expect(page.getByRole('cell', { name: 'Holy Triangle' })).toBeVisible();

  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Delete' }).click();
  expect(deleted).toBe(0);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('cell', { name: 'Mine' })).toHaveCount(0);
  expect(deleted).toBe(1);
});

async function adminSession(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
}

test('a price is saved as it was typed', async ({ page }) => {
  let saved: any;
  const settings = {
    version: 7, siteName: 'Tarawing', tagline: '', donationEnabled: false, donationMessage: '', supportEmail: 'a@example.test',
    requireEmailVerification: false,
    pricing: { tarot: { detail: 299, deepInsights: 499 }, astrology: { detail: 599, deepInsights: 999 }, spreads: { detail: 399, deepInsights: 599 } },
    aiMechanism: { autoGenerateOnPayment: true, endpoints: [] }, paymentMethods: [],
    smtp: { enabled: false, host: '', port: 587, secure: false, username: '', fromName: 'T', fromEmail: '', replyTo: '', publicSiteUrl: 'http://localhost:3300' },
    emailTemplates: [], pdfTemplates: [], freeformTemplates: [],
  };
  await adminSession(page);
  await page.route('**/api/admin/settings', (route) => {
    if (route.request().method() !== 'PUT') return json(route, settings);
    saved = route.request().postDataJSON();
    return json(route, { settings: { ...settings, ...saved, version: 8 } });
  });

  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Report pricing' }).click();
  const price = page.getByLabel('Tarot Deep Insights price');
  await price.click();
  await price.press('Control+a');
  await price.pressSequentially('12.50');
  await expect(price).toHaveValue('12.50');
  await price.press('Control+a');
  await price.press('Backspace');
  await price.pressSequentially('3.99');
  await expect(price).toHaveValue('3.99');
  await page.getByLabel('Spreads detailed report price').fill('2.5');
  await page.getByRole('button', { name: 'Save settings' }).click();

  await expect(page.getByText('Saved.')).toBeVisible();
  expect(saved.pricing.tarot).toEqual({ detail: 299, deepInsights: 399 });
  expect(saved.pricing.spreads).toEqual({ detail: 250, deepInsights: 599 });
  expect(Object.keys(saved).sort(), 'only what changed is sent, with the version it was made to').toEqual(['pricing', 'version']);
  expect(saved.version).toBe(7);
});

test('Deep Insights are drafted, then published only after confirming', async ({ page }) => {
  const calls: string[] = [];
  const reading = {
    id: 'rd_report', userId: USER.id, userEmail: USER.email, type: 'tarot', question: null, status: 'detail_unpaid',
    createdAt: '2026-12-01T00:00:00.000Z', resultBasic: {}, simpleReport: null, detailedReport: null,
    deepInsightsReport: null, deepInsightsDraft: 'A draft from the AI.', aiPrompt: 'Prompt', adminNotes: null,
  };
  await adminSession(page);
  await page.route(/\/api\/admin\/readings(?:\?.*)?$/, (route) => json(route, { items: [reading], nextCursor: null }));
  await page.route('**/api/admin/readings/rd_report', (route) => json(route, reading));
  await page.route('**/api/admin/readings/rd_report/deep-insights/*', (route) => {
    calls.push(route.request().url().split('/').pop()!);
    return json(route, { ok: true });
  });

  await page.goto('/admin/readings?id=rd_report');
  await expect(page.getByLabel('Section 1 text')).toHaveValue('A draft from the AI.');
  await expect(page.getByText(/the customer cannot see anything here/)).toBeVisible();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.', { exact: false })).toBeVisible();

  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Publish to customer' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Publish to customer' }).click();
  await expect(page.getByText('Published.', { exact: true })).toBeVisible();
  expect(calls).toEqual(['save-draft', 'save-manual']);
});

test('a report stored as sections is shown with headings and lists', async ({ page }) => {
  await page.route('**/api/**', (route) => json(route, []));
  await page.route('**/api/share/key_doc', (route) => json(route, {
    type: 'tarot', createdAt: '2026-12-18T00:00:00.000Z', resultBasic: { cards: [] },
    simpleReport: 'NEXT 7 DAYS\n1. Write it down.',
    simpleReportDoc: { version: 1, sections: [{ heading: 'NEXT 7 DAYS', blocks: [{ type: 'numbered', start: 1, items: ['Write it down.'] }] }] },
  }));
  await page.goto('/share/key_doc');
  await expect(page.getByRole('heading', { name: 'NEXT 7 DAYS' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Write it down.' })).toBeVisible();
});

test('a paid report takes one follow-up question', async ({ page }) => {
  let sent: unknown;
  let followUp: unknown = null;
  await signedIn(page);
  await mockReading(page, () => view({
    simpleReport: 'Simple.',
    deepInsights: { ...NO_DEEP, ordered: true, paid: true, ready: true, report: 'The report.', canAskFollowUp: !followUp, followUp },
  }));
  await page.route('**/api/readings/rd_report/follow-up', (route) => {
    sent = route.request().postDataJSON();
    followUp = { question: 'Which first?', askedAt: '2026-12-18T00:00:00.000Z', answer: null, answeredAt: null };
    return json(route, view({ simpleReport: 'Simple.' }));
  });

  await page.goto('/readings/rd_report');
  await expect(page.getByText('The answer is ready within three days.')).toBeVisible();
  await page.getByLabel('Ask one follow-up question').fill('Which first?');
  await page.getByRole('button', { name: 'Send question' }).click();

  await expect(page.getByText('Your answer is being prepared', { exact: false })).toBeVisible();
  await expect(page.getByText(/ready within three days of your question/)).toBeVisible();
  await expect(page.getByText('Which first?')).toBeVisible();
  await expect(page.getByLabel('Ask one follow-up question')).toHaveCount(0);
  expect(sent).toEqual({ question: 'Which first?' });
});

test('a follow-up is answered from the admin reading page', async ({ page }) => {
  const calls: unknown[] = [];
  const reading = {
    id: 'rd_report', userId: USER.id, userEmail: USER.email, type: 'tarot', question: null, status: 'detail_unpaid',
    createdAt: '2026-12-01T00:00:00.000Z', resultBasic: {}, simpleReport: null, detailedReport: null,
    deepInsightsReport: 'Published report.', aiPrompt: 'Prompt', adminNotes: null,
    followupQuestion: 'Which first?', followupDraft: 'A drafted answer.', followupAnswer: null,
  };
  await adminSession(page);
  await page.route(/\/api\/admin\/readings(?:\?.*)?$/, (route) => json(route, { items: [reading], nextCursor: null }));
  await page.route('**/api/admin/readings/rd_report', (route) => json(route, reading));
  await page.route('**/api/admin/readings/rd_report/follow-up/*', (route) => {
    calls.push([route.request().url().split('/').pop(), route.request().postDataJSON()]);
    return json(route, { ok: true });
  });

  await page.goto('/admin/readings?id=rd_report');
  await expect(page.getByText('Which first?')).toBeVisible();
  const answer = page.getByLabel('Follow-up answer');
  await expect(answer).toHaveValue('A drafted answer.');
  await answer.fill('Look at the first card.');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Publish answer' }).click();

  await expect(page.getByText('Answer published.')).toBeVisible();
  expect(calls).toEqual([['save-manual', { text: 'Look at the first card.' }]]);
});

for (const [type, wording] of [
  ['holy_triangle', 'A person checks your report, which is ready within three days of your payment being confirmed.'],
  ['personal_reading', 'A reader writes your answer, which is ready within three days of your payment being confirmed.'],
]) {
  test(`the payment dialog and the wait say when it is ready: ${type}`, async ({ page }) => {
    let paid = false;
    await signedIn(page);
    await mockReading(page, () => view({
      type, simpleReport: 'Simple.',
      deepInsights: paid ? { ...NO_DEEP, ordered: true, paid: true, pending: true, orderStatus: 'paid', reference: 'TW-THREEDAY' } : NO_DEEP,
    }));
    await page.route('**/api/pricing', (route) => json(route, { membership: {}, cardPayments: true }));
    await page.route('**/api/orders', (route) => json(route, { id: 'ord_3', amountCents: 599, reference: 'TW-THREEDAY', status: 'pending' }));
    await page.goto('/readings/rd_report');
    await page.getByRole('button', { name: /\$5\.99/ }).click();
    await expect(page.getByRole('dialog')).toContainText(wording);
    paid = true;
    await page.reload();
    await expect(page.getByText(/ready within three days of your payment/)).toBeVisible();
  });
}

test('a report that is late no longer promises three days', async ({ page }) => {
  await signedIn(page);
  await mockReading(page, () => view({
    simpleReport: 'Simple.',
    deepInsights: { ...NO_DEEP, ordered: true, paid: true, pending: true, late: true, orderStatus: 'paid', reference: 'TW-TOOLATE1' },
  }));
  await page.route('**/api/pricing', (route) => json(route, { membership: {}, cardPayments: true }));
  await page.goto('/readings/rd_report');
  await expect(page.getByText(/taking longer than the three days we promised.*TW-TOOLATE1/)).toBeVisible();
  await expect(page.getByText(/ready within three days/)).toHaveCount(0);
});

test('an answer that is late no longer promises three days', async ({ page }) => {
  await signedIn(page);
  await mockReading(page, () => view({
    simpleReport: 'Simple.',
    deepInsights: {
      ...NO_DEEP, ordered: true, paid: true, ready: true, report: 'The report.',
      followUp: { question: 'Which first?', askedAt: '2026-12-18T00:00:00.000Z', answer: null, answeredAt: null, late: true },
    },
  }));
  await page.goto('/readings/rd_report');
  await expect(page.getByText(/answer.*taking longer than the three days we promised/)).toBeVisible();
  await expect(page.getByText(/ready within three days/)).toHaveCount(0);
});
