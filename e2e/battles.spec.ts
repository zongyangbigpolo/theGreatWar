import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const catalog = JSON.parse(readFileSync('apps/web/dist/data/catalog.json', 'utf8')) as { battles: { id: string }[] };

for (const { id } of catalog.battles) {
  for (const lang of ['zh', 'en'] as const) {
    test(`${id} renders and plays in ${lang}`, async ({ page }, info) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

      await page.goto(`?battle=${id}&lang=${lang}`);
      await expect(page.locator('.tgw-info h2')).not.toBeEmpty();
      await expect(page.locator('.tgw-map canvas').first()).toBeVisible();

      await page.locator('.tgw-tick').last().click();
      await expect(page.locator('.tgw-narrative h3')).not.toBeEmpty();
      await page.waitForTimeout(2500);
      await page.screenshot({ path: info.outputPath(`${id}-${lang}.png`) });

      expect(errors).toEqual([]);
    });
  }
}
