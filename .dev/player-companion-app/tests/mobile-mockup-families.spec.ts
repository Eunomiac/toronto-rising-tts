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

function isMobileProject(testInfo: TestInfo) {
  return testInfo.project.name === 'mobile-chromium'
    || testInfo.project.name === 'mobile-landscape-chromium';
}

async function waitForMap(page: Page) {
  await expect(page.locator('.map-surface__status')).toContainText('Street map ready', { timeout: 30_000 });
}

async function jumpMapTo(page: Page, lng: number, lat: number, zoom: number) {
  await page.evaluate(({ lng: nextLng, lat: nextLat, zoom: nextZoom }) => {
    const map = (window as Window & {
      __trPlayerMap?: { jumpTo: (options: { center: [number, number]; zoom: number }) => void };
    }).__trPlayerMap;
    map?.jumpTo({ center: [nextLng, nextLat], zoom: nextZoom });
  }, { lng, lat, zoom });
  // Tiles can keep the map from ever going idle; a short settle is enough for the symbol hit-test.
  await page.waitForTimeout(250);
}

async function openSiteAt(page: Page, lng: number, lat: number) {
  await jumpMapTo(page, lng, lat, 16);
  const canvas = page.locator('.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

async function closeOpenMenu(page: Page) {
  const expanded = page.locator('.icon-rail__button[aria-expanded="true"]');
  if (await expanded.count() === 0) return;
  await expanded.first().click();
  await expect(page.locator('.icon-rail.is-menu-open')).toHaveCount(0);
}

test.describe('mobile mockup families', () => {
  test('Project Dashboard badge and free-space menu opening', async ({ page }, testInfo) => {
    test.skip(!isMobileProject(testInfo), 'Mobile chrome only');
    test.setTimeout(60_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    const games = page.getByRole('button', { name: 'Project Dashboard' });
    await expect(games).toBeVisible();
    await expect(games.locator('.companion-token__glyph')).toBeVisible();

    await page.getByRole('button', { name: /Map Layers/i }).click();
    const mapLayers = page.locator('.icon-rail__item').filter({ has: page.getByRole('button', { name: /Map Layers/i }) });
    await expect(mapLayers).toHaveAttribute('data-open-side', /left|right/);
    await expect(page.getByRole('button', { name: 'Rosedale' })).toBeVisible();

    await page.getByRole('button', { name: /Homestead/i }).click();
    const homestead = page.locator('.icon-rail__item').filter({ has: page.getByRole('button', { name: /Homestead/i }) });
    await expect(homestead).toHaveAttribute('data-open-side', /left|right/);
    await expect(page.getByRole('button', { name: /Affair/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rosedale' })).toHaveCount(0);

    await games.click();
    await expect(page.getByRole('heading', { name: "Aishe's Ambitions" })).toBeVisible();
  });

  test('Selected District panel shows sheet aspects and domain control', async ({ page }, testInfo) => {
    test.skip(!isMobileProject(testInfo), 'Mobile chrome only');
    test.setTimeout(60_000);
    await prepareNetwork(page, testInfo);
    // Select after the map is ready so a short landscape fitBounds cannot clear the URL pick.
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await page.getByRole('button', { name: /Map Layers/i }).click();
    await page.getByRole('button', { name: 'St. James Town', exact: true }).click();
    await closeOpenMenu(page);

    const panel = page.getByTestId('selected-district');
    await expect(panel).toContainText('St. James Town');
    await expect(panel).toContainText('Ischemic +');
    await expect(panel).toContainText('Phlegmatic −');
    await expect(panel).toContainText('Boulevard Of Broken Dreams');
    await expect(panel).toContainText('Upon losing a Contest in Social Combat, suffer one point of aggravated Willpower damage.');
    await expect(panel).toContainText('Think Of Me');
    await expect(panel).toContainText('Free Reroll');
    await expect(panel.locator('.district-panel__droplets')).toBeVisible();
    await panel.getByRole('button', { name: /Affair/i }).click();
    await expect(panel).toContainText('AFFAIR:');

    await panel.getByRole('button', { name: 'Smooth Criminal' }).click();
    await expect(panel).toContainText('+2 bonus to Stealth and Larceny rolls to avoid detection.');
    await panel.getByRole('button', { name: 'Think Of Me' }).click();
    await expect(panel).toContainText('+2 bonus to rolls by Kindred of Clan Lasombra to use Dominate.');

    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page).not.toHaveURL(/district=StJamesTown/);
  });

  test('site-over-district cards keep a bottom peek band', async ({ page }, testInfo) => {
    test.skip(!isMobileProject(testInfo), 'Mobile chrome only');
    test.setTimeout(60_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    const sites = await (await page.request.get('/generated/sites.geojson')).json() as {
      features: Array<{
        properties: { key: string; name: string; hub?: boolean; districtKey: string };
        geometry: { type: string; coordinates: [number, number] };
      }>;
    };
    const site = sites.features.find((feature) => !feature.properties.hub && feature.geometry.type === 'Point');
    expect(site).toBeTruthy();
    // Non-hub markers stay filtered until toggled (or their district is selected).
    await page.getByRole('button', { name: /Sites/i }).click();
    await page.getByRole('button', { name: site!.properties.name, exact: true }).click();
    await closeOpenMenu(page);
    const [lng, lat] = site!.geometry.coordinates;
    await openSiteAt(page, lng, lat);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    const siteCard = dialog.locator('.card-modal__image--site');
    const districtCard = dialog.locator('.card-modal__image--district');
    await expect(siteCard).toBeVisible();
    await expect(districtCard).toBeVisible();

    const siteBox = await siteCard.boundingBox();
    const districtBox = await districtCard.boundingBox();
    expect(siteBox).not.toBeNull();
    expect(districtBox).not.toBeNull();
    // Same packed width; site bottom sits near the resonance row (~63% down the district).
    expect(Math.abs(siteBox!.width - districtBox!.width)).toBeLessThan(4);
    expect(Math.abs(siteBox!.x + siteBox!.width / 2 - (districtBox!.x + districtBox!.width / 2))).toBeLessThan(4);
    const siteBottom = siteBox!.y + siteBox!.height;
    const coverRatio = (siteBottom - districtBox!.y) / districtBox!.height;
    expect(coverRatio).toBeGreaterThan(0.58);
    expect(coverRatio).toBeLessThan(0.68);
    const peek = (districtBox!.y + districtBox!.height) - siteBottom;
    expect(peek).toBeGreaterThan(24);
  });

  test('hub cards flip with a tap and close when tapping outside', async ({ page }, testInfo) => {
    test.skip(!isMobileProject(testInfo), 'Mobile chrome only');
    test.setTimeout(60_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    const sites = await (await page.request.get('/generated/sites.geojson')).json() as {
      features: Array<{
        properties: { key: string; name: string; hub?: boolean };
        geometry: { type: string; coordinates: [number, number] };
      }>;
    };
    const hub = sites.features.find((feature) => (
      feature.properties.key === 'CasaLoma'
      && feature.properties.hub
      && feature.geometry.type === 'Point'
    )) ?? sites.features.find((feature) => feature.properties.hub && feature.geometry.type === 'Point');
    expect(hub).toBeTruthy();
    const [lng, lat] = hub!.geometry.coordinates;
    await openSiteAt(page, lng, lat);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByText('TAP TO VIEW DISTRICT')).toBeVisible();
    await dialog.getByRole('button', { name: /Tap to view District/i }).click();
    await expect(dialog.getByText('TAP TO VIEW SITE HUB')).toBeVisible();

    const stage = page.getByTestId('card-zoom-stage');
    await stage.dispatchEvent('dblclick', { bubbles: true, cancelable: true, clientX: 220, clientY: 260 });
    await expect(stage).not.toHaveAttribute('data-scale', '1.00');

    await dialog.click({ position: { x: 8, y: 8 } });
    await expect(dialog).toHaveCount(0);
  });
});
