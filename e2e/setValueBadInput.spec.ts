import { expect, test } from '@playwright/test';

import { type } from './utils';

test.describe('setValue with invalid number input', () => {
  test('should clear invalid number input text when setting an empty value', async ({
    page,
  }) => {
    await page.goto('/setValueBadInput');

    const age = page.locator('input[name="age"]');
    const isBadInput = () =>
      age.evaluate((input: HTMLInputElement) => input.validity.badInput);

    await type(age, '1e');
    await expect.poll(isBadInput).toBe(true);

    await page.locator('#setValue').click();
    await expect.poll(isBadInput).toBe(false);
  });

  test('should clear invalid number input text when resetting to an empty value', async ({
    page,
  }) => {
    await page.goto('/setValueBadInput');

    const age = page.locator('input[name="age"]');
    const isBadInput = () =>
      age.evaluate((input: HTMLInputElement) => input.validity.badInput);

    await type(age, '1e');
    await expect.poll(isBadInput).toBe(true);

    await page.locator('#reset').click();
    await expect.poll(isBadInput).toBe(false);
  });
});
