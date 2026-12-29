import { expect, test } from '@playwright/test';

test.describe('form setValueAsyncStrictMode', () => {
  test('should set async input value correctly', async ({ page }) => {
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(Date.now());
    await page.goto('/setValueAsyncStrictMode');

    const input = page.locator('#input');
    await expect(input).toHaveValue('test');

    // Let the Controller render each update before the next 10 ms timer fires.
    for (const value of ['A', 'B', 'C', 'D']) {
      await page.clock.runFor(10);
      await expect(input).toHaveValue(value);
    }

    await page.locator('#submit').click();
    await expect(page.locator('#result')).toHaveText(
      '["test","A","B","C","D"]',
    );
  });
});
