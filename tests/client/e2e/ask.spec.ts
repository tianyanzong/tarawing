import { expect, test, type Page } from '@playwright/test';

const view = {
  id: 'rd_ask', type: 'personal_reading', category: 'personal', question: 'Should I move?', status: 'new',
  createdAt: '2027-01-01T00:00:00.000Z', owned: true, mine: false, resultBasic: { kind: 'personal' },
  simpleReport: null, detailedUnlocked: false, detailedPaid: false, detailedReport: null,
  deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false, report: null },
  pricing: { deepInsightsCents: 4900 },
};

async function mockApi(page: Page, sent: Record<string, unknown>[]) {
  const json = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ data }) });
  await page.route('**/api/pricing', (route) => route.fulfill(json({ personal: { detail: 0, deepInsights: 4900 } })));
  await page.route('**/api/readings', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(json({ id: 'rd_ask', resultBasic: { kind: 'personal' } }, 201));
  });
  await page.route('**/api/readings/rd_ask', (route) => route.fulfill(json(view)));
  await page.route('**/api/readings/rd_ask/simple-report', (route) => route.fulfill(
    json({ simpleReport: 'Your question has been received.', saved: false }),
  ));
}

test('a question is sent for a personal answer, on a phone too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const sent: Record<string, unknown>[] = [];
  await mockApi(page, sent);

  await page.goto('/ask');
  await expect(page.getByText('$49.00 per question')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Write the question you want answered.')).toBeVisible();
  await page.getByLabel('Your question').fill('Should I move?');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Your request' })).toBeVisible();
  expect(sent).toEqual([{ type: 'personal_reading', question: 'Should I move?', requestId: expect.any(String) }]);
  await expect(page.getByText('to book this reading. It is $49.00.')).toBeVisible();
  await expect(page.getByText(/detailed report/i)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});
