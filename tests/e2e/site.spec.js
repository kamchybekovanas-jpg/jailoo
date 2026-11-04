import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const LANGS = ['en', 'ru', 'ky'];
const PAGES = ['/', '/tours', '/tours/ala-kul-pass-trek', '/experiences', '/partners', '/about', '/plan-your-trip', '/faq', '/privacy'];

for (const lang of LANGS) {
  for (const p of PAGES) {
    test(`${lang}${p}: renders, Kyrgyz glyphs use brand fonts, no serious axe issues`, async ({ page }) => {
      await page.goto(`/${lang}${p}`);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toHaveCount(1);
      // AT-01: the brand fonts contain Ң Ө Ү (cyrillic-ext) — no fallback font is used.
      const ok = await page.evaluate(async () => {
        await document.fonts.ready;
        return document.fonts.check('16px "Golos Text"', 'Жайлоо · Ысык-Көл · Үй · Ңң') && document.fonts.check('500 32px Literata', 'Ысык-Көл Ңң');
      });
      expect(ok).toBe(true);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const serious = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
      expect(serious, JSON.stringify(serious.map((v) => [v.id, v.nodes.length]))).toEqual([]);
    });
  }
}

test('AT-02: switching language keeps the tour and the query', async ({ page, isMobile }) => {
  await page.goto('/en/tours/ala-kul-pass-trek?utm_source=test');
  if (isMobile) await page.click('[data-nav-open]');
  await page.locator('[data-nav] a[hreflang="ky"]').click();
  await expect(page).toHaveURL(/\/ky\/tours\/ala-kul-pass-trek\?utm_source=test$/);
});

test('GEN-03: mobile menu traps focus and closes with Escape', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await page.goto('/en/');
  await page.click('[data-nav-open]');
  await expect(page.locator('[data-nav]')).toHaveClass(/is-open/);
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.querySelector('[data-nav]').contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-nav]')).not.toHaveClass(/is-open/);
});

test('AT-04 + AT-15: keyboard-only enquiry with live estimate and accessible errors', async ({ page }) => {
  await page.goto('/en/plan-your-trip?tour=ala-kul-pass-trek');
  await page.fill('#f-travellers', '4');
  await page.fill('#f-single_rooms', '1');
  await expect(page.locator('[data-estimate-body]')).toContainText('3,960');
  await page.locator('[data-submit]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-error-summary]')).toBeVisible();
  await expect(page.locator('#f-name')).toBeFocused();
  await page.keyboard.type('Keyboard User');
  await page.keyboard.press('Tab');
  await page.keyboard.type('keyboard@example.com');
  await page.fill('#f-message', 'Testing with the keyboard only.');
  await page.locator('#f-consent').focus();
  await page.keyboard.press('Space');
  await page.locator('[data-submit]').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/thank-you\?ref=JL-\d{4}-\d{5}/);
  await expect(page.locator('[data-reference]')).toHaveText(/JL-\d{4}-\d{5}/);
});

test('AT-03: filters update results in place and the URL', async ({ page }) => {
  await page.goto('/en/tours');
  await page.selectOption('#flt-region', 'naryn');
  await expect(page).toHaveURL(/region=naryn/);
  await expect(page.locator('#result-count')).toHaveText(/2 tours/);
  await page.reload();
  await expect(page.locator('#result-count')).toHaveText(/2 tours/);
});
