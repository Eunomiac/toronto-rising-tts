import { expect, test } from '@playwright/test';

test('a named address opens the map and keeps the games token', async ({ page }) => {
  await page.goto('/?session=tts-tr&user=aishe');
  await expect(page.getByRole('button', { name: 'Games' })).toBeVisible();
  await page.getByRole('button', { name: 'Games' }).click();
  await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
  await expect(page.getByText('No games are open.')).toBeVisible();
});

test('an unknown name asks for a character', async ({ page }) => {
  await page.goto('/?user=someone');
  await expect(page.getByRole('heading', { name: 'Toronto Rising' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Games' })).toHaveCount(0);
});
