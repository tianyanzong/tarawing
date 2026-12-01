import { expect, test, type Page } from '@playwright/test';

const USER = {
  id: 'usr_preview',
  name: 'Preview Reader',
  email: 'preview@tarawing.app',
  role: 'normal',
  createdAt: '2026-10-26T10:00:00.000Z',
};

const ADMIN = {
  id: 'adm_preview',
  username: 'preview-admin',
  role: 'super',
  permissions: [],
  isSuper: true,
};

const ADMIN_SETTINGS = {
  siteName: 'Tarawing',
  tagline: 'Read the Cosmos. Find Your Path.',
  donationEnabled: true,
  donationMessage: 'Support Tarawing',
  supportEmail: 'support@tarawing.app',
  requireEmailVerification: false,
  pricing: {
    tarot: { detail: 299, deepInsights: 499 },
    astrology: { detail: 599, deepInsights: 999 },
    spreads: { detail: 399, deepInsights: 599 },
  },
  aiMechanism: {
    autoGenerateOnPayment: true,
    endpoints: [{
      id: 'aip_preview',
      name: 'OpenAI primary',
      adapter: 'openai',
      model: 'gpt-4.1-mini',
      baseUrl: 'https://api.openai.com/v1',
      enabled: true,
      order: 0,
      hasApiKey: true,
    }],
  },
  paymentMethods: [{
    id: 'pm_paypal',
    name: 'PayPal',
    enabled: true,
    qrImage: 'data:image/png;base64,iVBORw0KGgo=',
    order: 0,
  }],
  smtp: {
    enabled: true,
    host: 'smtp.example.com',
    port: 587,
    secure: false,
    username: 'mailer',
    fromName: 'Tarawing',
    fromEmail: 'hello@tarawing.app',
    replyTo: 'support@tarawing.app',
    publicSiteUrl: 'http://localhost:3300',
    hasPassword: true,
  },
  emailTemplates: [{
    id: 'eml_preview',
    name: 'Verification email',
    kind: 'email_verification',
    status: 'enabled',
    subject: 'Verify your Tarawing account',
    body: 'Verify your email: {{action_url}}',
    createdAt: '2026-10-26T10:00:00.000Z',
    updatedAt: '2026-10-26T10:00:00.000Z',
  }],
  pdfTemplates: [{
    id: 'pdf_preview',
    name: 'Detailed report',
    kind: 'detail',
    status: 'enabled',
    content: '{{title}}\n\n{{report_body}}\n\n{{footer}}',
    createdAt: '2026-10-26T10:00:00.000Z',
    updatedAt: '2026-10-26T10:00:00.000Z',
  }],
  freeformTemplates: [{
    id: 'free_preview',
    name: 'Account check-in',
    subject: 'Hello {{name}}',
    body: 'We are checking in about your Tarawing account.',
    createdAt: '2026-10-26T10:00:00.000Z',
    updatedAt: '2026-10-26T10:00:00.000Z',
  }],
};

const READING = {
  id: 'rd_preview',
  type: 'tarot',
  category: 'tarot',
  question: 'What should I notice?',
  status: 'new',
  resultBasic: { deck: 'tarot', cards: [] },
  detailedReportReady: true,
  deepInsightsReady: true,
  createdAt: '2026-10-26T10:00:00.000Z',
};

async function useUserSession(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('tarawing_token', 'preview-user-token');
  });
  await page.route('**/api/auth/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: USER }),
  }));
  await page.route(/\/api\/readings(?:\?.*)?$/, (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          items: cursor
            ? [{ ...READING, id: 'rd_preview_2', question: 'Second page reading' }]
            : [READING],
          nextCursor: cursor ? null : 'reading-page-2',
        },
      }),
    });
  });
}

async function useAdminSession(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('tarawing_admin_token', 'preview-admin-token');
  });
  await page.route('**/api/admin/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: ADMIN }),
  }));
  await page.route(/\/api\/admin\/users(?:\?.*)?$/, (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          items: [{
            id: cursor ? 'usr_preview_2' : 'usr_preview',
            name: cursor ? 'Second Page Reader' : 'Preview Reader',
            email: cursor ? 'second@tarawing.app' : 'preview@tarawing.app',
            role: 'normal',
            lastActive: null,
            createdAt: '2026-10-26T10:00:00.000Z',
          }],
          nextCursor: cursor ? null : 'users-page-2',
        },
      }),
    });
  });
  await page.route(/\/api\/admin\/orders(?:\?.*)?$/, (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          items: [{
            id: cursor ? 'ord_preview_2' : 'ord_preview',
            userId: USER.id,
            userEmail: USER.email,
            productCode: cursor ? 'detail_spreads' : 'detail_tarot',
            amountCents: cursor ? 399 : 299,
            currency: 'USD',
            channel: 'qr:pm_paypal',
            status: cursor ? 'detail_tobepaid' : 'detail_tobepaid',
            paidAt: null,
            createdAt: '2026-10-26T10:00:00.000Z',
          }],
          nextCursor: cursor ? null : 'orders-page-2',
        },
      }),
    });
  });
  await page.route(/\/api\/admin\/readings(?:\?.*)?$/, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: { items: [READING], nextCursor: null },
    }),
  }));
  await page.route('**/api/admin/readings/rd_preview', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        ...READING,
        userId: USER.id,
        simpleReport: null,
        detailedReport: null,
        deepInsightsReport: null,
        aiPrompt: 'Use this admin-only prompt to generate a deeper reading.',
        adminNotes: null,
      },
    }),
  }));
  await page.route('**/api/admin/settings', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: ADMIN_SETTINGS }),
  }));
}

test('query-param routes prerender and expose their page controls', async ({ page }) => {
  const routes = [
    { path: '/tarot?deck=playing_cards', heading: 'Draw a card' },
    { path: '/spreads?type=lenormand_pair', heading: 'The Sacred Layout Engine' },
    { path: '/spreads?type=gypsy_cross', heading: 'The Sacred Layout Engine' },
    { path: '/astrology?mode=seven_planets', heading: 'Astrology' },
  ];

  for (const route of routes) {
    await page.goto(route.path);
    await expect(page.getByRole('heading', { name: route.heading, level: 1 })).toBeVisible();
  }

  await useAdminSession(page);
  await page.goto('/admin/readings?id=rd_preview');
  await expect(page.getByRole('heading', { name: 'Readings', level: 1 })).toBeVisible();
  await expect(page.getByLabel('AI generation prompt')).toHaveValue(/admin-only prompt/);
});

test('user auth provider restores the session without the dashboard circular logo', async ({ page }) => {
  await useUserSession(page);
  await page.route('**/api/readings/rd_preview/export-pdf*', (route) => route.fulfill({
    status: 200,
    contentType: 'application/pdf',
    body: '%PDF-1.4\n%%EOF',
  }));
  await page.goto('/dashboard');

  await expect(page.getByRole('heading', { name: 'Your dashboard', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Your dashboard' })).toBeVisible();

  await expect(page.locator('img.brand-logo--circular')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download detail PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download Deep Insights PDF' })).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download detail PDF' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('tarot-detailed.pdf');

  await page.getByRole('button', { name: 'Load more readings' }).click();
  await expect(page.getByText('Second page reading')).toBeVisible();

  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('tarawing_token'))).toBeNull();
});

test('normal user navigating to admin is redirected home', async ({ page }) => {
  await useUserSession(page);
  await page.goto('/admin/users');

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Read the Cosmos. Find Your Path.' })).toBeVisible();
});

test('expired admin session navigating to admin returns to admin login', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('tarawing_admin_token', 'expired-admin-token');
  });
  await page.route('**/api/admin/me', (route) => route.fulfill({
    status: 401,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Your session has expired. Please sign in again.' }),
  }));

  await page.goto('/admin/users');

  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('tarawing_admin_token'))).toBeNull();
});

test('live admin session expiry redirects to admin login', async ({ page }) => {
  const expiresAt = Math.floor(Date.now() / 1000) + 2;
  const payload = Buffer.from(JSON.stringify({ kind: 'admin', exp: expiresAt })).toString('base64url');
  const token = `preview-header.${payload}.preview-signature`;

  await page.addInitScript((adminToken) => {
    window.localStorage.setItem('tarawing_admin_token', adminToken);
  }, token);
  await page.route('**/api/admin/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: ADMIN }),
  }));

  await page.goto('/admin/users');

  await expect(page).toHaveURL(/\/admin\/login$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('tarawing_admin_token'))).toBeNull();
});

test('valid admin session navigating to the user dashboard is redirected home', async ({ page }) => {
  await useAdminSession(page);
  await page.goto('/dashboard');

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Read the Cosmos. Find Your Path.' })).toBeVisible();
});

test('user and admin login forms use the same width without demo credentials', async ({ page }) => {
  await page.goto('/login');
  const loginForm = page.locator('.auth-form');
  await expect(loginForm).toBeVisible();
  await expect(page.getByText(/Demo account:/)).toHaveCount(0);
  const loginWidth = await loginForm.evaluate((element) => element.getBoundingClientRect().width);

  await page.goto('/register');
  const registerForm = page.locator('.auth-form');
  await expect(registerForm).toBeVisible();
  const registerWidth = await registerForm.evaluate((element) => element.getBoundingClientRect().width);

  await page.goto('/admin/login');
  const adminLoginForm = page.locator('.auth-form');
  await expect(adminLoginForm).toBeVisible();
  const adminLoginWidth = await adminLoginForm.evaluate((element) => element.getBoundingClientRect().width);

  expect(loginWidth).toBe(420);
  expect(registerWidth).toBe(loginWidth);
  expect(adminLoginWidth).toBe(loginWidth);
});

test('admin auth provider renders the square logo and clears the admin session on logout', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await useAdminSession(page);
  await page.goto('/admin/users');

  await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
  const logo = page.locator('img.brand-logo--square');
  await expect(logo).toBeVisible();
  await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Load more users' }).click();
  await expect(page.getByText('Second Page Reader')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('tarawing_admin_token'))).toBeNull();
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(pageErrors).toEqual([]);
});

test('admin orders append the next cursor page', async ({ page }) => {
  await useAdminSession(page);
  await page.goto('/admin/orders');

  await expect(page.getByText('detail_tarot')).toBeVisible();
  await page.getByRole('button', { name: 'Load more orders' }).click();
  await expect(page.getByText('detail_spreads')).toBeVisible();
});

test('admin settings exposes Features and Templates with SMTP and verification controls', async ({ page }) => {
  await useAdminSession(page);
  await page.goto('/admin/settings');

  await expect(page.getByRole('button', { name: 'General', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Report pricing', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AI mechanism', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Payment methods', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Features', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Templates', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'SMTP', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'AI mechanism', exact: true }).click();
  await expect(page.getByText('OpenAI primary', { exact: true })).toBeVisible();
  await expect(page.getByLabel('API key replacement for OpenAI primary')).toHaveAttribute('placeholder', /configured/i);

  await page.getByRole('button', { name: 'Payment methods', exact: true }).click();
  await expect(page.getByText('PayPal')).toBeVisible();
  await expect(page.getByAltText('PayPal QR code')).toBeVisible();

  await page.getByRole('button', { name: 'Features', exact: true }).click();
  await expect(page.getByLabel('SMTP host')).toHaveValue('smtp.example.com');
  await expect(page.getByLabel('SMTP password')).toHaveAttribute('placeholder', /configured/i);
  await expect(page.getByRole('button', { name: 'Send test email' })).toBeVisible();
  await expect(page.getByLabel('Require email verification before login')).not.toBeChecked();

  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Email templates' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'PDF report templates' })).toBeVisible();
  await expect(page.getByText('Verification email', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add email template' }).click();
  await expect(page.getByText('New email template', { exact: true })).toBeVisible();
  const newEmailTemplate = page.locator('.settings-list-item').filter({ hasText: 'New email template' });
  const existingEmailTemplate = page.locator('.settings-list-item').filter({ hasText: 'Verification email' });
  await newEmailTemplate.getByLabel('Status').selectOption('enabled');
  await expect(existingEmailTemplate.getByLabel('Status')).toHaveValue('disabled');
  await expect(newEmailTemplate.getByRole('button', { name: 'Delete' })).toBeDisabled();

  await page.getByRole('button', { name: 'Add PDF template' }).click();
  await expect(page.getByText('New PDF template', { exact: true })).toBeVisible();
  const newPdfTemplate = page.locator('.settings-list-item').filter({ hasText: 'New PDF template' });
  const existingPdfTemplate = page.locator('.settings-list-item').filter({
    has: page.locator('strong').filter({ hasText: /^Detailed report$/ }),
  });
  await newPdfTemplate.getByLabel('Status').selectOption('enabled');
  await expect(existingPdfTemplate.getByLabel('Status')).toHaveValue('disabled');

  await page.getByRole('button', { name: 'Free templates', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Free templates' })).toBeVisible();
  await page.getByRole('button', { name: 'Add free template' }).click();
  await expect(page.getByText('New free template', { exact: true })).toBeVisible();
});

test('admin can contact a user with a freeform template', async ({ page }) => {
  let contactPayload: { subject?: string; body?: string } | null = null;
  await useAdminSession(page);
  await page.route('**/api/admin/users/usr_preview/contact', (route) => {
    contactPayload = route.request().postDataJSON();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: { sent: true } }),
    });
  });

  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Contact' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByLabel('Free template').selectOption('free_preview');
  await expect(page.getByLabel('Email subject')).toHaveValue('Hello {{name}}');
  await page.getByRole('button', { name: 'Send email' }).click();

  await expect(page.getByText('Email sent to preview@tarawing.app.')).toBeVisible();
  expect(contactPayload).toEqual({
    subject: 'Hello {{name}}',
    body: 'We are checking in about your Tarawing account.',
  });
});

test('admin monitor lists email errors and searches by date and event type', async ({ page }) => {
  let lastMonitorUrl = '';
  await useAdminSession(page);
  await page.route('**/api/admin/monitor*', (route) => {
    lastMonitorUrl = route.request().url();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          items: [{
            id: 'log_email_error',
            adminId: null,
            adminName: null,
            action: 'email.password_reset.error',
            target: 'usr_preview',
            meta: {
              level: 'error',
              message: 'Password-reset email failed',
              errorMessage: 'SMTP unavailable',
            },
            createdAt: '2026-11-08T01:00:00.000Z',
          }],
          eventTypes: [
            'email.password_reset.error',
            'settings.update',
          ],
        },
      }),
    });
  });

  await page.goto('/admin/monitor');
  await expect(page.getByRole('heading', { name: 'Monitor', level: 1 })).toBeVisible();
  await expect(page.locator('tbody').getByText('email / password reset / error')).toBeVisible();
  await expect(page.locator('tbody').getByText('Password-reset email failed')).toBeVisible();

  const monitorLink = page.getByRole('link', { name: 'Monitor', exact: true });
  const adminAccountsLink = page.getByRole('link', { name: 'Admin accounts', exact: true });
  const monitorBox = await monitorLink.boundingBox();
  const adminAccountsBox = await adminAccountsLink.boundingBox();
  expect(monitorBox && adminAccountsBox && monitorBox.y < adminAccountsBox.y).toBe(true);

  await page.getByLabel('From date').fill('2026-11-01');
  await page.getByLabel('To date').fill('2026-11-08');
  await page.getByLabel('Event type').selectOption('email.password_reset.error');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect.poll(() => {
    const url = new URL(lastMonitorUrl);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    return {
      hasValidFrom: !!from && !Number.isNaN(Date.parse(from)),
      hasValidTo: !!to && !Number.isNaN(Date.parse(to)),
      eventType: url.searchParams.get('eventType'),
    };
  }).toEqual({
    hasValidFrom: true,
    hasValidTo: true,
    eventType: 'email.password_reset.error',
  });
});

test('admin navigation offers Monitor only with the settings permission', async ({ page }) => {
  let permissions = ['orders'];
  await useAdminSession(page);
  await page.route('**/api/admin/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: { ...ADMIN, role: 'admin', isSuper: false, permissions } }),
  }));

  await page.goto('/admin/orders');
  await expect(page.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Monitor', exact: true })).toHaveCount(0);

  permissions = ['settings'];
  await page.reload();
  await expect(page.getByRole('link', { name: 'Monitor', exact: true })).toBeVisible();
});

test('admin orders show owner email and verification controls', async ({ page }) => {
  await useAdminSession(page);
  await page.goto('/admin/orders');

  await expect(page.getByText(USER.email).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verify payment' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reject payment' }).first()).toBeVisible();
});

test('admin refunds a paid order only after confirming', async ({ page }) => {
  let refundCalls = 0;
  await useAdminSession(page);
  await page.route(/\/api\/admin\/orders(?:\?.*)?$/, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        items: [{
          id: 'ord_paid_preview',
          userId: USER.id,
          userEmail: USER.email,
          productCode: 'detail_tarot',
          amountCents: 299,
          currency: 'USD',
          channel: 'qr:pm_paypal',
          status: refundCalls ? 'refunded' : 'paid',
          paidAt: '2026-10-26T10:00:00.000Z',
          createdAt: '2026-10-26T10:00:00.000Z',
        }],
        nextCursor: null,
      },
    }),
  }));
  await page.route('**/api/admin/orders/ord_paid_preview/refund', (route) => {
    refundCalls += 1;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: { refunded: true } }),
    });
  });

  await page.goto('/admin/orders');
  const refundButton = page.getByRole('button', { name: 'Refund', exact: true });

  page.once('dialog', (dialog) => dialog.dismiss());
  await refundButton.click();
  expect(refundCalls).toBe(0);

  let confirmation = '';
  page.once('dialog', (dialog) => {
    confirmation = dialog.message();
    return dialog.accept();
  });
  await refundButton.click();
  await expect(page.getByRole('cell', { name: 'refunded', exact: true })).toBeVisible();
  await expect(refundButton).toHaveCount(0);
  expect(confirmation).toContain('does not move money');
  expect(refundCalls).toBe(1);
});

test('QR payment dialog keeps Deep Insights disabled until detail payment is verified', async ({ page }) => {
  await useUserSession(page);
  await page.route('**/api/readings/rd_payment_preview', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_payment_preview',
        type: 'tarot',
        category: 'tarot',
        question: 'How should I proceed?',
        status: 'detail_unpaid',
        createdAt: '2026-10-30T10:00:00.000Z',
        owned: true,
        resultBasic: { deck: 'tarot', cards: [] },
        simpleReport: 'A free simple report.',
        detailedUnlocked: true,
        detailedPaid: false,
        detailedReport: 'The detailed report remains available after skipping payment.',
        detailPayment: {
          orderId: 'ord_payment_preview',
          orderStatus: 'pending',
          amountCents: 299,
        },
        deepInsights: {
          ordered: false,
          paid: false,
          ready: false,
          pending: false,
          submitted: false,
          report: null,
          orderId: null,
          orderStatus: null,
        },
        pricing: { detailCents: 299, deepInsightsCents: 499 },
      },
    }),
  }));
  await page.route('**/api/payment-methods', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: [
        {
          id: 'pm_paypal',
          name: 'PayPal',
          qrImage: 'data:image/png;base64,iVBORw0KGgo=',
          order: 0,
        },
        {
          id: 'pm_stripe',
          name: 'Stripe',
          qrImage: 'data:image/png;base64,iVBORw0KGgo=',
          order: 1,
        },
      ],
    }),
  }));

  await page.goto('/readings/rd_payment_preview');

  await expect(page.getByText('The detailed report remains available after skipping payment.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Get Deep Insights Report/ })).toBeDisabled();
  await page.getByRole('button', { name: /Pay detailed report/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByAltText('PayPal QR code')).toBeVisible();
  await expect(page.getByAltText('Stripe QR code')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip payment and view report' })).toBeVisible();
});

test('completed Deep Insights report exposes a PDF export', async ({ page }) => {
  await useUserSession(page);
  await page.route('**/api/readings/rd_deep_pdf', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_deep_pdf',
        type: 'tarot',
        category: 'tarot',
        question: 'How should I proceed?',
        status: 'detail_paid',
        createdAt: '2026-10-31T10:00:00.000Z',
        owned: true,
        resultBasic: { deck: 'tarot', cards: [] },
        simpleReport: 'Simple report.',
        detailedUnlocked: true,
        detailedPaid: true,
        detailedReport: 'Detailed report.',
        detailPayment: { orderId: null, orderStatus: 'paid', amountCents: 299 },
        deepInsights: {
          ordered: true,
          paid: true,
          ready: true,
          pending: false,
          submitted: false,
          report: 'Deep Insights report body.',
          orderId: null,
          orderStatus: 'paid',
        },
        pricing: { detailCents: 299, deepInsightsCents: 499 },
      },
    }),
  }));
  await page.route('**/api/readings/rd_deep_pdf/export-pdf?tier=deep_insights', (route) => route.fulfill({
    status: 200,
    contentType: 'application/pdf',
    body: '%PDF-1.4\n%%EOF',
  }));

  await page.goto('/readings/rd_deep_pdf');
  const exportButton = page.getByRole('button', { name: 'Export Deep Insights PDF' });
  await expect(exportButton).toBeVisible();
  const requestPromise = page.waitForRequest((request) => request.url().includes('/export-pdf?tier=deep_insights'));
  await exportButton.click();
  const request = await requestPromise;
  expect(request.url()).toContain('/api/readings/rd_deep_pdf/export-pdf?tier=deep_insights');
});

test('login exposes password recovery and offers verification resend', async ({ page }) => {
  let resendBody: unknown;
  await page.route('**/api/auth/login', (route) => route.fulfill({
    status: 403,
    contentType: 'application/json',
    body: JSON.stringify({
      error: 'Verify your email before signing in.',
      details: { code: 'EMAIL_NOT_VERIFIED' },
    }),
  }));
  await page.route('**/api/auth/resend-verification', (route) => {
    resendBody = route.request().postDataJSON();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: { ok: true } }),
    });
  });

  await page.goto('/login');
  await expect(page.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
  await page.getByLabel('Email').fill('reader@example.com');
  await page.getByLabel('Password').fill('test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resend verification email' })).toBeVisible();
  await page.getByRole('button', { name: 'Resend verification email' }).click();
  await expect(page.getByText('A new verification email has been sent.')).toBeVisible();
  expect(resendBody).toEqual({ email: 'reader@example.com' });
});

test('forgot, reset, and verify email pages complete their API flows', async ({ page }) => {
  await page.route('**/api/auth/forgot-password', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: { ok: true } }),
  }));
  await page.route('**/api/auth/reset-password', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: { ok: true } }),
  }));
  await page.route('**/api/auth/verify-email', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: { verified: true } }),
  }));

  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill('reader@example.com');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('If that email is registered, a reset link has been sent.')).toBeVisible();

  await page.goto('/reset-password?token=reset-token');
  await page.getByLabel('New password').fill('new-password');
  await page.getByLabel('Confirm password').fill('new-password');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByText('Your password has been reset.')).toBeVisible();

  await page.goto('/verify-email?token=verify-token');
  await expect(page.getByText('Your email is verified.')).toBeVisible();
});

test('tarot draw renders loaded image artwork instead of generated placeholder art', async ({ page }) => {
  await page.route('**/api/readings', (route) => route.fulfill({
    status: 201,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_preview',
        resultBasic: {
          deck: 'tarot',
          cards: [{
            position: 'Draw',
            card: {
              name: 'The Fool',
              meaning: 'New beginnings.',
              reversed: false,
              arcana: 'major',
              num: 0,
            },
          }],
        },
      },
    }),
  }));
  await page.route('**/api/readings/rd_preview', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_preview',
        type: 'tarot',
        category: 'tarot',
        question: null,
        status: 'new',
        createdAt: '2026-10-26T10:00:00.000Z',
        owned: true,
        resultBasic: null,
        simpleReport: null,
        detailedUnlocked: false,
        detailedReport: null,
        deepInsights: {
          ordered: false,
          paid: false,
          ready: false,
          pending: false,
          report: null,
          orderId: null,
        },
        pricing: { detailCents: 299, deepInsightsCents: 499 },
      },
    }),
  }));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tarot?deck=tarot');
  await page.getByRole('button', { name: 'Draw', exact: true }).click();

  const artwork = page.locator('.card-art-stage img');
  await expect(artwork).toBeVisible();
  await expect.poll(() => artwork.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.tarot-card')).toHaveCount(1);
  expect(await page.locator('.tarot-card').evaluate((card) => card.getBoundingClientRect().width)).toBeLessThanOrEqual(252);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test('Lenormand Pair is first in Sacred Layout and renders two cards', async ({ page }) => {
  await page.route('**/api/readings', (route) => route.fulfill({
    status: 201,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_lenormand_preview',
        resultBasic: {
          spread: 'lenormand_pair',
          label: 'Lenormand Pair',
          deck: 'lenormand',
          cards: [
            {
              position: 'Subject',
              card: {
                name: 'Crossroad',
                meaning: 'A choice, options, a decision point.',
                n: 22,
              },
            },
            {
              position: 'Modifier',
              card: {
                name: 'Rider',
                meaning: 'News, messages, something arriving soon.',
                n: 1,
              },
            },
          ],
        },
      },
    }),
  }));
  await page.route('**/api/readings/rd_lenormand_preview', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_lenormand_preview',
        type: 'lenormand_pair',
        category: 'spreads',
        question: null,
        status: 'new',
        createdAt: '2026-10-27T10:00:00.000Z',
        owned: true,
        resultBasic: null,
        simpleReport: null,
        detailedUnlocked: false,
        detailedReport: null,
        deepInsights: {
          ordered: false,
          paid: false,
          ready: false,
          pending: false,
          report: null,
          orderId: null,
        },
        pricing: { detailCents: 399, deepInsightsCents: 599 },
      },
    }),
  }));

  await page.goto('/spreads?type=lenormand_pair');
  await expect(page.locator('.form-field select')).toHaveValue('lenormand_pair');
  await page.getByRole('button', { name: 'Deal the Lenormand Pair' }).click();
  await expect(page.locator('.tarot-card')).toHaveCount(2);

  for (const name of ['Crossroad', 'Rider']) {
    const artwork = page.getByAltText(`${name} card artwork`);
    await expect(artwork).toBeVisible();
    await expect.poll(() => artwork.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
  await expect(page.locator('.card-art-fallback')).toHaveCount(0);
});

test('Tarot Sacred Layout link and retired Lenormand URL use the spread query route', async ({ page }) => {
  await page.goto('/');
  const oracle = page.locator('.engine-cell').filter({ hasText: 'The Oracle Engine' });
  const sacred = page.locator('.engine-cell').filter({ hasText: 'The Sacred Layout Engine' });
  await expect(oracle.getByText('Lenormand', { exact: false })).toHaveCount(0);
  await expect(sacred.getByRole('link', { name: 'Lenormand Pair (2 cards)' })).toHaveAttribute(
    'href',
    '/spreads?type=lenormand_pair',
  );

  await page.goto('/tarot');
  await expect(page.getByRole('link', { name: 'Sacred Layout Engine' })).toHaveAttribute(
    'href',
    '/spreads?type=holy_triangle',
  );

  await page.goto('/tarot?deck=lenormand');
  await expect(page).toHaveURL(/\/spreads\?type=lenormand_pair$/);
});

test('spread cards keep uniform width and height with variable text', async ({ page }) => {
  await page.route('**/api/readings', (route) => route.fulfill({
    status: 201,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_spread_preview',
        resultBasic: {
          spread: 'holy_triangle',
          label: 'Holy Triangle',
          deck: 'tarot',
          cards: [
            {
              position: 'Past',
              card: {
                name: 'The Sun',
                meaning: 'Clarity.',
                reversed: false,
                arcana: 'major',
                num: 19,
              },
            },
            {
              position: 'Present',
              card: {
                name: 'The High Priestess',
                meaning: 'A much longer interpretation that spans several visual lines so the card heights cannot depend on the length of the explanation text.',
                reversed: true,
                arcana: 'major',
                num: 2,
              },
            },
            {
              position: 'Future',
              card: {
                name: 'Two of Wands',
                meaning: 'A deliberate choice between two possible directions.',
                reversed: false,
                arcana: 'minor',
                suit: 'wands',
                rank: 'Two',
              },
            },
          ],
        },
      },
    }),
  }));
  await page.route('**/api/readings/rd_spread_preview', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: {
        id: 'rd_spread_preview',
        type: 'holy_triangle',
        category: 'spreads',
        question: null,
        status: 'new',
        createdAt: '2026-10-27T10:00:00.000Z',
        owned: true,
        resultBasic: null,
        simpleReport: null,
        detailedUnlocked: false,
        detailedReport: null,
        deepInsights: {
          ordered: false,
          paid: false,
          ready: false,
          pending: false,
          report: null,
          orderId: null,
        },
        pricing: { detailCents: 399, deepInsightsCents: 599 },
      },
    }),
  }));

  await page.goto('/spreads?type=holy_triangle');
  await page.getByRole('button', { name: 'Deal the Holy Triangle' }).click();
  await expect(page.locator('.tarot-card')).toHaveCount(3);

  const boxes = await page.locator('.tarot-card').evaluateAll((cards) => cards.map((card) => {
    const rect = card.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }));

  expect(Math.max(...boxes.map((box) => box.width)) - Math.min(...boxes.map((box) => box.width))).toBeLessThanOrEqual(1);
  expect(Math.max(...boxes.map((box) => box.height)) - Math.min(...boxes.map((box) => box.height))).toBeLessThanOrEqual(1);
  expect(boxes[0].width).toBeGreaterThanOrEqual(240);
  expect(boxes[0].height).toBeCloseTo(560, 3);
});

test('horizontal logo loads on desktop and mobile without overflow', async ({ page }) => {
  await page.goto('/');
  const logo = page.locator('img.brand-logo--horizontal');
  await expect(logo).toBeVisible();
  await expect(logo).toHaveCSS('height', '84px');
  await expect(page.locator('.site-nav-outer')).toHaveCSS('background-color', 'rgb(244, 236, 216)');
  await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.currentSrc)).not.toContain('/_next/image');
  await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThanOrEqual(1300);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(logo).toBeVisible();
  await expect(logo).toHaveCSS('height', '68px');
  await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.currentSrc)).not.toContain('/_next/image');
  await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThanOrEqual(1300);
  await expect.poll(
    () => page.evaluate(() => {
      const nav = document.querySelector('.site-nav');
      return document.documentElement.scrollWidth <= window.innerWidth
        && nav instanceof HTMLElement
        && nav.getBoundingClientRect().left >= 0
        && nav.getBoundingClientRect().right <= window.innerWidth;
    }),
    { timeout: 10_000 },
  ).toBe(true);
});

test('homepage hero uses the supplied three-engines artwork', async ({ page }) => {
  await page.goto('/');

  const artwork = page.locator('img.home-three-engines');
  await expect(artwork).toBeVisible();
  await expect.poll(() => artwork.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(artwork).toHaveCSS('object-fit', 'contain');
  await expect(page.locator('.orbit-ring, .orbit-core, .orbit-node')).toHaveCount(0);
  await expect.poll(() => artwork.evaluate((image) => image.getBoundingClientRect().width)).toBeGreaterThanOrEqual(490);
  expect(await artwork.evaluate((image) => image.getBoundingClientRect().width)).toBeLessThanOrEqual(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.setViewportSize({ width: 900, height: 1000 });
  await page.reload();
  await expect(artwork).toBeVisible();
  await expect.poll(() => artwork.evaluate((image) => image.getBoundingClientRect().width)).toBeGreaterThanOrEqual(410);
  expect(await artwork.evaluate((image) => image.getBoundingClientRect().width)).toBeLessThanOrEqual(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(artwork).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test('homepage does not request missing local fonts or log hydration errors', async ({ page }) => {
  const missingFonts: string[] = [];
  const hydrationErrors: string[] = [];

  page.on('response', (response) => {
    if (response.url().includes('/fonts/') && response.status() >= 400) {
      missingFonts.push(response.url());
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error' && /hydrat/i.test(message.text())) {
      hydrationErrors.push(message.text());
    }
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  expect(missingFonts).toEqual([]);
  expect(hydrationErrors).toEqual([]);
});

test('page content aligns with the public navigation and footer width', async ({ page }) => {
  for (const path of ['/', '/login', '/faq', '/privacy', '/library', '/astrology']) {
    await page.goto(path);
    const widths = await page.evaluate(() => {
      const nav = document.querySelector('.site-nav');
      const main = document.querySelector('main .container');
      const footer = document.querySelector('.site-footer .container');
      return {
        nav: nav?.getBoundingClientRect().width ?? null,
        main: main?.getBoundingClientRect().width ?? null,
        footer: footer?.getBoundingClientRect().width ?? null,
      };
    });

    expect(widths.nav).not.toBeNull();
    expect(Math.abs(widths.main! - widths.nav!)).toBeLessThanOrEqual(1);
    expect(Math.abs(widths.footer! - widths.nav!)).toBeLessThanOrEqual(1);
  }
});

test('changing the password keeps this tab signed in with the new token', async ({ page }) => {
  await useUserSession(page);
  await page.route('**/api/auth/change-password', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: { ok: true, token: 'token-after-change' } }),
  }));
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Account', exact: false }).click();

  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Change password' }) });
  await form.locator('input[type=password]').nth(0).fill('old-password');
  await form.locator('input[type=password]').nth(1).fill('new-password');
  await form.getByRole('button', { name: 'Change password' }).click();

  await expect(form.getByText('Password updated.')).toBeVisible();
  // The init script restores the preview token on every load, so read it in place.
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('tarawing_token')))
    .toBe('token-after-change');
});

test('admin orders can list removed orders and restore one', async ({ page }) => {
  let restored = false;
  const removedOrder = {
    id: 'ord_removed', userId: USER.id, userEmail: 'removed@example.test', productCode: 'detail_tarot',
    amountCents: 299, currency: 'USD', channel: 'qr:pm_paypal', status: 'paid',
    paidAt: '2026-10-26T10:00:00.000Z', createdAt: '2026-10-26T10:00:00.000Z',
  };
  await useAdminSession(page);
  await page.route(/\/api\/admin\/orders(?:\?.*)?$/, (route) => {
    const removed = new URL(route.request().url()).searchParams.get('removed') === 'true';
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: { items: removed && !restored ? [removedOrder] : [], nextCursor: null } }),
    });
  });
  await page.route('**/api/admin/orders/ord_removed/restore', (route) => {
    restored = true;
    return route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ data: { restored: true } }),
    });
  });

  await page.goto('/admin/orders');
  await expect(page.getByText('No orders match this filter.')).toBeVisible();
  await page.getByLabel('Show removed orders').check();
  await expect(page.getByRole('cell', { name: removedOrder.userEmail })).toBeVisible();
  // A removed order is only restored, never refunded or removed again.
  await expect(page.getByRole('button', { name: 'Refund', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('No removed orders.')).toBeVisible();
  expect(restored).toBe(true);
});
