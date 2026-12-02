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
  await expect(page.getByRole('button', { name: 'Aishe' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Project Dashboard' })).toHaveCount(0);
});

test('cold login without session= still opens the map as the chosen character', async ({ page }) => {
  await page.route('**/api/sessions?as=*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ sessions: [] }),
    });
  });
  await page.route('**/api/session/*/chronicle', async (route) => {
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/api/session/*/pins', async (route) => {
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Toronto Rising' })).toBeVisible();
  await page.getByRole('button', { name: 'Aishe' }).click();
  await expect(page).toHaveURL(/user=aishe/);
  await expect(page).not.toHaveURL(/session=/);
  await expect(page.getByRole('button', { name: 'Project Dashboard' })).toBeVisible();
});
