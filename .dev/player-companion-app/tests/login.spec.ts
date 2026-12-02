import { expect, test } from '@playwright/test';

test('a named address opens the map and keeps the Project Dashboard token', async ({ page }) => {
  await page.route('**/api/sessions?as=*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ sessions: [] }),
    });
  });
  await page.goto('/?session=tts-tr&user=aishe');
  await expect(page.getByRole('button', { name: 'Project Dashboard' })).toBeVisible();
  await page.getByRole('button', { name: 'Project Dashboard' }).click();
  await expect(page.getByRole('heading', { name: "Aishe's Ambitions" })).toBeVisible();
  await expect(page.locator('button.project-card.card-type-new')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to map' })).toBeVisible();
  await expect(page.getByLabel('Logged in as')).toBeVisible();
});

test('an unknown name asks for a character', async ({ page }) => {
  await page.goto('/?user=someone');
  await expect(page.getByRole('heading', { name: 'Toronto Rising' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Project Dashboard' })).toHaveCount(0);
});
