import { test, expect } from '@playwright/test';

// baseURL is http://localhost:4321/physics/ (see playwright.config.ts).
// Paths are relative (no leading slash) so they resolve under /physics/.
const LANGS = ['ko', 'en', 'it'] as const;

for (const lang of LANGS) {
  test.describe(`${lang} hub`, () => {
    test(`/physics/${lang}/ returns 200 with lang="${lang}", an h1, and hreflang alternates`, async ({ page }) => {
      const response = await page.goto(`${lang}/`);
      expect(response, 'navigation response').not.toBeNull();
      expect(response!.status()).toBe(200);

      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1').first()).toBeVisible();

      for (const alt of LANGS) {
        await expect(
          page.locator(`link[rel="alternate"][hreflang="${alt}"]`),
          `hreflang alternate for ${alt}`,
        ).toHaveCount(1);
      }
    });
  });
}

test('root /physics/ page exists', async ({ page }) => {
  const response = await page.goto('');
  expect(response, 'navigation response').not.toBeNull();
  expect(response!.status()).toBe(200);
  await expect(page.locator('body')).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('en hub loads with no console errors when reduced motion is requested', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    const response = await page.goto('en/');
    expect(response?.status()).toBe(200);
    await page.waitForLoadState('networkidle');

    expect(errors, errors.join('\n')).toEqual([]);
  });
});

// PLAN §10 B21: standalone explainer pages live at /<lang>/contents/<slug>/, the index at /<lang>/contents/;
// the old addresses forward (src/components/ui/Moved.astro), keeping the #hash.
test.describe('contents', () => {
  test('index lists the explainer pages under contents/', async ({ page }) => {
    const response = await page.goto('en/contents/');
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('a.own__title[href$="/en/contents/alice/"]')).toHaveCount(1);
  });

  test('index ends with the explainers outside the topic pages, announced ones without a link', async ({ page }) => {
    await page.goto('ko/contents/');
    const last = page.locator('#own-title ~ .group').last();
    await expect(last.locator('h3')).toHaveText('토픽 페이지 밖의 설명');
    // built index-only explainers are links; announced ones (src/data/planned-explainers.ts) are marked 준비 중
    await expect(last.locator('a.own__title[href$="/ko/contents/kobra/"]')).toHaveCount(1);
    const planned = last.locator('li:has(.own__title--planned)');
    for (const li of await planned.all()) await expect(li.locator('.own__place')).toHaveText('준비 중');
  });

  test('explainer page opens at contents/<slug>/ and links back to its place', async ({ page }) => {
    const response = await page.goto('en/contents/alice/');
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1').first()).toHaveText('ALICE');
    await expect(page.locator('.explainer-after__place a')).toHaveAttribute('href', /\/en\/heavy-ion\/#/);
  });

  test('old explainer address forwards to contents/, keeping the hash', async ({ page }) => {
    await page.goto('en/heavy-ion/alice/#s-1-2');
    await page.waitForURL(/\/en\/contents\/alice\/#s-1-2$/);
  });

  test('memos saved under the old explainer address move to the new one', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(
        'physics.memo',
        JSON.stringify({
          '/physics/en/heavy-ion/alice': { title: 'ALICE', memos: { 'm:old1': 'from before the move' }, nums: { 'm:old1': '1.1' } },
          '/physics/en/contents/alice': { title: 'ALICE', memos: { 'm:new1': 'after' }, nums: { 'm:new1': '1.2' } },
        }),
      );
    });
    await page.goto('en/contents/alice/?memo=1');
    await expect
      .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('physics.memo') ?? '{}')))
      .toEqual({
        '/physics/en/contents/alice': {
          title: 'ALICE',
          memos: { 'm:new1': 'after', 'm:old1': 'from before the move' },
          nums: { 'm:new1': '1.2', 'm:old1': '1.1' },
        },
      });
  });

  test('old index address forwards to contents/', async ({ page }) => {
    await page.goto('ko/explanations/');
    await page.waitForURL(/\/ko\/contents\/$/);
  });
});
