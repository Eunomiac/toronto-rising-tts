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

async function forceViewportHover(page: Page) {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = ((query: string) => {
      if (query.includes('hover: none')) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener() {},
          removeListener() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() { return false; },
        } as MediaQueryList;
      }
      return original(query);
    }) as typeof window.matchMedia;
  });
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
}

test.describe('mobile map affordances', () => {
  test('panning uses the viewport center as district hover without selecting', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile-only map assertions');
    test.setTimeout(60_000);
    await forceViewportHover(page);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    const labels = await (await page.request.get('/generated/labels.geojson')).json() as {
      features: Array<{ properties: { key: string }; geometry: { coordinates: [number, number] } }>;
    };
    const rosedale = labels.features.find((feature) => feature.properties.key === 'Rosedale');
    expect(rosedale).toBeTruthy();
    const [lng, lat] = rosedale!.geometry.coordinates;
    await jumpMapTo(page, lng, lat, 13.6);

    await expect(page.locator('.district-html-label--hovered[data-district-key="Rosedale"]')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByTestId('selected-district')).toHaveCount(0);
    await expect(page).not.toHaveURL(/district=Rosedale/);
  });

  test('district and site image popups pinch-zoom via double-tap', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile-only map assertions');
    test.setTimeout(60_000);
    await forceViewportHover(page);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    const sites = await (await page.request.get('/generated/sites.geojson')).json() as {
      features: Array<{
        properties: { key: string; name: string; hub?: boolean };
        geometry: { type: string; coordinates: [number, number] };
      }>;
    };
    const hub = sites.features.find((feature) => feature.properties.hub && feature.geometry.type === 'Point');
    expect(hub).toBeTruthy();
    const [lng, lat] = hub!.geometry.coordinates;
    await jumpMapTo(page, lng, lat, 16);

    const canvas = page.locator('.maplibregl-canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    const stage = page.getByTestId('card-zoom-stage');
    await expect(stage).toHaveAttribute('data-scale', '1.00');

    await stage.dispatchEvent('dblclick', { bubbles: true, cancelable: true, clientX: 200, clientY: 320 });

    await expect(stage).not.toHaveAttribute('data-scale', '1.00');
    const scale = Number(await stage.getAttribute('data-scale'));
    expect(scale).toBeGreaterThan(1);
  });
});
