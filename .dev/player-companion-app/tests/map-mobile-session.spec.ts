import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';

const relayedResponses = new Map<string, { status: number; contentType: string; body: Buffer }>();

async function relayThroughTestRunner(route: Route) {
  const url = route.request().url();
  const cached = relayedResponses.get(url);
  if (cached) {
    await route.fulfill(cached);
    return;
  }
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
      const payload = {
        status: response.status,
        contentType: response.headers.get('content-type') ?? 'application/octet-stream',
        body: Buffer.from(await response.arrayBuffer()),
      };
      if (response.ok) relayedResponses.set(url, payload);
      await route.fulfill(payload);
      return;
    } catch {
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 150));
    }
  }
  await route.abort();
}

async function prepareNetwork(page: Page, testInfo: TestInfo) {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL === 'string' && baseURL.startsWith('https://')) {
    const origin = new URL(baseURL).origin;
    await page.route(`${origin}/**`, relayThroughTestRunner);
  }
  await page.route('https://tiles.openfreemap.org/**', relayThroughTestRunner);
}

async function mockSessionPins(page: Page, sessionCode: string) {
  await page.route(`**/api/session/${sessionCode}/pins`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        sessionCode,
        updatedAt: '2026-11-29T12:00:00.000Z',
        live: true,
        pins: [
          { charKey: 'aishe', siteKey: 'ArtGallery', visible: true },
          { charKey: 'rashid', siteKey: 'ArtGallery', visible: true },
          { charKey: 'fomorach', siteKey: 'BierMarkt', visible: true },
        ],
      }),
    });
  });
}

test.describe('mobile session map flows', () => {
test('mobile session pins stay present through district open and close', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile-only map assertions');
  test.setTimeout(60_000);
  await prepareNetwork(page, testInfo);
  await mockSessionPins(page, 'tts-tr');

  await page.goto('/?session=tts-tr&user=aishe');
  await expect(page.locator('.map-surface__status')).toContainText('Street map ready', { timeout: 30_000 });

  await page.getByRole('button', { name: /Map Layers/i }).click();
  await page.getByRole('button', { name: 'Rosedale' }).click();
  await expect(page.getByTestId('selected-district')).toContainText('Rosedale');

  await page.getByRole('button', { name: 'Close district details' }).click();
  await expect(page.getByTestId('selected-district')).toHaveCount(0);
  await expect(page).not.toHaveURL(/district=Rosedale/);

  const pins = page.locator('.player-session-pin');
  await expect(pins).toHaveCount(3);
  const displays = await pins.evaluateAll((elements) => elements.map((element) => getComputedStyle(element).display));
  expect(displays.every((value) => value !== 'none')).toBe(true);
});

test('closing mobile district details returns the camera to the active session area', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile-only map assertions');
  test.setTimeout(60_000);
  await prepareNetwork(page, testInfo);
  await mockSessionPins(page, 'tts-tr');

  await page.goto('/?session=tts-tr&user=aishe&district=Rosedale');
  await expect(page.locator('.map-surface__status')).toContainText('Street map ready', { timeout: 30_000 });
  await expect(page.getByTestId('selected-district')).toContainText('Rosedale');

  await page.getByRole('button', { name: 'Close district details' }).click();
  await expect(page.getByTestId('selected-district')).toHaveCount(0);

  const center = await page.evaluate(() => {
    const map = (window as Window & {
      __trPlayerMap?: { getCenter: () => { lng: number; lat: number } };
    }).__trPlayerMap;
    if (!map) return null;
    const current = map.getCenter();
    return { lng: current.lng, lat: current.lat };
  });

  expect(center).not.toBeNull();
  expect(center?.lng).toBeCloseTo(-79.39, 2);
  expect(center?.lat).toBeCloseTo(43.65, 2);
});
});
