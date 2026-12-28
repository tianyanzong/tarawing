import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const CARD = { name: 'The Fool', meaning: 'New beginnings.', reversed: false, arcana: 'major', num: 0 };

/** Answers draw requests with one card and records what the page sent. */
async function mockDraw(page: Page) {
  const requests: Array<Record<string, unknown>> = [];
  await page.route('**/api/readings', (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    requests.push(body);
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'rd_draw',
          resultBasic: {
            spread: body.type, label: 'Preview', deck: 'tarot', cards: [{ position: 'Draw', card: CARD }],
          },
        },
      }),
    });
  });
  // The report panel under the cards is not what these tests are about.
  await page.route('**/api/readings/rd_draw', (route) => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Not needed here.' }),
  }));
  return requests;
}

const veil = (page: Page) => page.getByRole('group', { name: 'Shuffle gesture area' });
const meter = (page: Page) => page.getByRole('progressbar', { name: 'Gesture collected' });

async function trace(page: Page) {
  await veil(page).scrollIntoViewIfNeeded();
  const box = (await veil(page).boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.move(box.x + box.width - 10, box.y + box.height - 10, { steps: 80 });
}

test('a traced gesture fills the meter, is sent as a digest and then resets', async ({ page }) => {
  const requests = await mockDraw(page);
  await page.goto('/tarot');
  await expect(meter(page)).toHaveAttribute('aria-valuenow', '0');

  await trace(page);
  await expect(meter(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByText('Your gesture is ready.')).toBeVisible();
  await page.getByRole('button', { name: 'Draw', exact: true }).click();

  await expect(page.locator('.tarot-card')).toHaveCount(1);
  expect(requests[0].entropy).toMatch(/^[0-9a-f]{64}$/);
  await expect(meter(page)).toHaveAttribute('aria-valuenow', '0');

  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].entropy).not.toBe(requests[0].entropy);
});

for (const { path, button, type } of [
  { path: '/spreads?type=holy_triangle', button: 'Deal the Holy Triangle', type: 'holy_triangle' },
  { path: '/astrology?mode=seven_planets', button: 'Deal the Seven Planets', type: 'seven_planets' },
]) {
  test(`${type} offers the ritual and can be dealt by keyboard without it`, async ({ page }) => {
    const requests = await mockDraw(page);
    await page.goto(path);
    await expect(veil(page)).toBeVisible();

    // The server renders the button before React can answer it; a key pressed
    // in between is lost.
    const deal = page.getByRole('button', { name: button });
    await page.waitForFunction(
      (node) => Object.keys(node as object).some((key) => key.startsWith('__reactProps')),
      await deal.elementHandle(),
    );
    await deal.focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('.tarot-card')).toHaveCount(1);
    expect(requests[0].type).toBe(type);
    expect(requests[0].entropy).toMatch(/^[0-9a-f]{64}$/);
  });
}

test('without Web Crypto the ritual is hidden and the draw still works', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.crypto, 'subtle', { value: undefined, configurable: true });
  });
  const requests = await mockDraw(page);
  await page.goto('/tarot');
  await expect(page.getByRole('button', { name: 'Draw', exact: true })).toBeVisible();
  await expect(veil(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Draw', exact: true }).click();

  await expect(page.locator('.tarot-card')).toHaveCount(1);
  expect(requests[0]).not.toHaveProperty('entropy');
});

/** A real deal from the server's own code, as POST /api/readings answers it. */
function realDraw() {
  const server = createRequire(path.resolve(process.cwd(), '../server/package.json'));
  const shuffler = server('./domain/shuffle').createShuffler();
  return {
    id: 'rd_draw',
    resultBasic: server('./services/cardService').drawSpread('holy_triangle', shuffler),
    drawProof: server('./domain/shuffle/deal').drawProof(shuffler),
  };
}

for (const changed of [false, true]) {
  test(`the browser deals the cards again and ${changed ? 'notices a changed one' : 'finds the same ones'}`, async ({ page }) => {
    const draw = realDraw();
    if (changed) draw.resultBasic.cards[0].isReversed = !draw.resultBasic.cards[0].isReversed;
    await mockDraw(page);
    await page.route('**/api/readings', (route) => route.fulfill({
      status: 201, contentType: 'application/json', body: JSON.stringify({ data: draw }),
    }));
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/spreads?type=holy_triangle');
    await page.getByRole('button', { name: 'Deal the Holy Triangle' }).click();

    await page.getByText('How these cards were drawn').click();
    await expect(page.getByText(draw.drawProof.seed, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Check this draw' }).click();
    await expect(page.getByText(changed ? /came out differently/ : /the same cards, in the same order/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
}

test('on a phone a finger drag does not scroll and nothing overflows', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/tarot');
  await expect(veil(page)).toHaveCSS('touch-action', 'none');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});
