import { expect, test } from '@playwright/test';

const ADDRESS = /[\w.+-]+@[\w-]+\.[a-z]+/g;

/** What Cloudflare does to a page on its way: addresses in text and links are replaced, unless told not to. */
function throughCloudflare(html: string) {
  return html
    .split(/(<!--email_off-->[\s\S]*?<!--\/email_off-->|<(?:script|noscript|textarea|head)\b[\s\S]*?<\/(?:script|noscript|textarea|head)>)/)
    .map((part, index) => (index % 2 ? part : part
      .replace(/href="mailto:[^"]*"/g, 'href="/cdn-cgi/l/email-protection#00"')
      .replace(/>[^<]+/g, (text) => text.replace(ADDRESS, '<span class="__cf_email__">[email&#160;protected]</span>'))))
    .join('');
}

for (const [path, address] of [
  ['/faq', 'help@example.test'],
  ['/faq', 'privacy@example.test'],
  ['/library', 'tarot@example.test'],
  ['/library/the-fool', 'library@example.test'],
]) {
  test(`${address} on ${path} reaches the visitor as written`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let sent = '';
    await page.route(`**${path}`, async (route) => {
      const response = await route.fetch();
      sent = throughCloudflare(await response.text());
      await route.fulfill({ response, body: sent });
    });
    await page.goto(path);
    await expect.poll(() => page.evaluate(() => Object.keys(document.body).some((key) => key.startsWith('__react')))).toBe(true);
    await expect(page.getByText(address).first()).toBeAttached();
    expect(sent).not.toContain('email-protection');
    expect(sent).not.toContain('__cf_email__');
    expect(errors).toEqual([]);
  });
}
