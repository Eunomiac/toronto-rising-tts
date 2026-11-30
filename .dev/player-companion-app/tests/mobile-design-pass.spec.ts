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

async function waitForMap(page: Page) {
  await expect(page.locator('.map-surface__status')).toContainText('Street map ready', { timeout: 60_000 });
}

async function readMapZoom(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const map = (window as Window & { __trPlayerMap?: { getZoom: () => number } }).__trPlayerMap;
    return map?.getZoom() ?? null;
  });
}

async function jumpMapTo(page: Page, lng: number, lat: number, zoom: number) {
  await page.evaluate(({ lng: nextLng, lat: nextLat, zoom: nextZoom }) => {
    const map = (window as Window & {
      __trPlayerMap?: {
        jumpTo: (options: { center: [number, number]; zoom: number }) => void;
        getZoom: () => number;
        fire: (type: string) => void;
      };
    }).__trPlayerMap;
    if (!map) return;
    map.jumpTo({ center: [nextLng, nextLat], zoom: nextZoom });
    // Ensure zoomend reaches React even if MapLibre coalesces the jump.
    if (Math.abs(map.getZoom() - nextZoom) > 0.01) {
      map.jumpTo({ center: [nextLng, nextLat], zoom: nextZoom });
    }
    map.fire('zoomend');
  }, { lng, lat, zoom });
  await expect.poll(async () => await readMapZoom(page), {
    timeout: 5_000,
  }).toBeCloseTo(zoom, 1);
}

async function openRailMenu(page: Page, name: RegExp) {
  await page.getByRole('button', { name }).click();
  await expect(page.locator('.icon-rail__item.is-open')).toBeVisible();
}

test.describe('Mobile design document pass', () => {
  test('mobile portrait: menu closes after an item click and avoids sticky hover scale', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    await page.getByRole('button', { name: /^Hunting$/i }).click();
    await expect(page.locator('.icon-rail__item.is-open')).toBeVisible();
    const scale = await page.locator('.icon-rail__item.is-open .icon-rail__lift').evaluate((el) => {
      const value = getComputedStyle(el).transform;
      if (value === 'none') return 1;
      const match = /matrix\(([^,]+)/.exec(value);
      return match ? Number.parseFloat(match[1]!) : 1;
    });
    expect(scale).toBeLessThan(1.05);

    await page.getByRole('button', { name: /^Choleric$/i }).click();
    await expect(page.locator('.icon-rail__item.is-open')).toHaveCount(0);
  });

  test('mobile landscape: open menu is flush under its header and stays in viewport', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-landscape-chromium', 'Landscape phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    await openRailMenu(page, /^Homestead$/i);
    const geometry = await page.evaluate(() => {
      const open = document.querySelector('.icon-rail__item.is-open') as HTMLElement | null;
      const hdr = open?.querySelector('.icon-rail__header') as HTMLElement | null;
      const label = open?.querySelector('.icon-rail__header-text') as HTMLElement | null;
      const pnl = open?.querySelector('.icon-rail__panel') as HTMLElement | null;
      const button = open?.querySelector('.icon-rail__button') as HTMLElement | null;
      if (!open || !hdr || !label || !pnl || !button) return null;
      const openSide = open.dataset.openSide ?? 'right';
      const headerBox = hdr.getBoundingClientRect();
      const labelBox = label.getBoundingClientRect();
      const panelBox = pnl.getBoundingClientRect();
      const diamond = button.getBoundingClientRect();
      return {
        openSide,
        headerLeft: headerBox.left,
        headerRight: Math.max(headerBox.right, diamond.right),
        labelLeft: labelBox.left,
        labelRight: labelBox.right,
        panelLeft: panelBox.left,
        panelRight: panelBox.right,
        panelTop: panelBox.top,
        headerBottom: Math.max(headerBox.bottom, diamond.bottom),
        panelBottom: panelBox.bottom,
        viewportHeight: window.innerHeight,
        viewportWidth: window.innerWidth,
        panelWidth: panelBox.width,
        stripLeft: Math.min(diamond.left, headerBox.left),
        stripRight: Math.max(diamond.right, headerBox.right),
        diamondLeft: diamond.left,
        diamondRight: diamond.right,
      };
    });
    expect(geometry).not.toBeNull();
    if (!geometry) return;

    expect(Math.abs(geometry.panelTop - geometry.headerBottom)).toBeLessThan(10);
    if (geometry.openSide === 'left') {
      expect(Math.abs(geometry.panelRight - geometry.stripRight)).toBeLessThan(14);
      // Label sits against the diamond, not stranded on the far edge of the bar.
      expect(geometry.diamondLeft - geometry.labelRight).toBeLessThan(20);
      expect(geometry.diamondLeft - geometry.labelRight).toBeGreaterThan(-4);
    } else {
      expect(Math.abs(geometry.panelLeft - geometry.stripLeft)).toBeLessThan(14);
      expect(geometry.labelLeft - geometry.diamondRight).toBeLessThan(20);
      expect(geometry.labelLeft - geometry.diamondRight).toBeGreaterThan(-4);
    }
    expect(geometry.panelRight).toBeLessThanOrEqual(geometry.viewportWidth + 2);
    expect(geometry.panelLeft).toBeGreaterThanOrEqual(-2);
    expect(geometry.panelBottom).toBeLessThanOrEqual(geometry.viewportHeight + 2);
    expect(geometry.panelWidth).toBeLessThan(geometry.viewportWidth * 0.55);

    await page.getByRole('button', { name: /^Affair$/i }).click();
    await expect(page.locator('.icon-rail__item.is-open')).toHaveCount(0);
  });

  test('district focus stays at or above zoom 13.5', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    await openRailMenu(page, /^Map Layers$/i);
    await page.getByRole('button', { name: /^Rosedale$/i }).click();
    await expect.poll(async () => await readMapZoom(page), {
      timeout: 5_000,
    }).toBeGreaterThanOrEqual(13.45);
  });

  test('site name labels appear at zoom 13.5', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);

    await jumpMapTo(page, -79.39, 43.6535, 13.5);
    await expect.poll(async () => page.locator('.site-html-marker.is-label-visible').count(), {
      timeout: 10_000,
    }).toBeGreaterThan(0);
  });

  test('hunting overlay focuses Toronto near 11.5', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await openRailMenu(page, /^Hunting$/i);
    await page.getByRole('button', { name: /^ALL$/i }).click();
    await page.waitForTimeout(1000);
    const zoom = await readMapZoom(page);
    expect(zoom).not.toBeNull();
    expect(zoom!).toBeGreaterThan(11.2);
    expect(zoom!).toBeLessThan(12.2);
  });

  test('initial load zoom is about 12.5', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await page.waitForTimeout(400);
    const zoom = await readMapZoom(page);
    expect(zoom).not.toBeNull();
    expect(zoom!).toBeGreaterThan(12.2);
    expect(zoom!).toBeLessThan(12.8);
  });

  test('toronto locator marker tip sits on downtown Toronto at low zoom', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await jumpMapTo(page, -79.3832, 43.6532, 9.0);
    await expect(page.locator('.toronto-locator')).toBeVisible();
    const offset = await page.evaluate(() => {
      const map = (window as Window & {
        __trPlayerMap?: {
          project: (lngLat: [number, number]) => { x: number; y: number };
        };
      }).__trPlayerMap;
      const marker = document.querySelector('.toronto-locator') as HTMLElement | null;
      if (!map || !marker) return null;
      const expected = map.project([-79.3832, 43.6532]);
      const box = marker.getBoundingClientRect();
      const mapBox = map.getContainer().getBoundingClientRect();
      // Marker uses anchor:bottom — tip should land on TORONTO_HOME (City Hall).
      const mx = box.left + box.width / 2 - mapBox.left;
      const my = box.bottom - mapBox.top;
      return { dx: mx - expected.x, dy: my - expected.y };
    });
    expect(offset).not.toBeNull();
    if (!offset) return;
    expect(Math.abs(offset.dx)).toBeLessThan(40);
    expect(Math.abs(offset.dy)).toBeLessThan(40);
  });

  test('card graphics fill most of the viewport with pinch stage present', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'mobile-chromium'
      && testInfo.project.name !== 'mobile-landscape-chromium',
      'Phone viewports only',
    );
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await openRailMenu(page, /^Coteries$/i);
    await page.locator('.icon-rail__item.is-open .icon-rail__option--district').first().click();
    const stage = page.getByTestId('card-zoom-stage');
    await expect(stage).toBeVisible();
    const image = page.locator('.card-modal__image--coterie, .card-modal__image').first();
    await expect(image).toBeVisible();
    const box = await image.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (!box || !viewport) return;
    // Size Correction references: nearly edge-to-edge with only minimal inset.
    expect(box.width).toBeGreaterThan(viewport.width * 0.88);
    expect(box.height).toBeGreaterThan(viewport.height * 0.35);
  });

  test('homestead blurb sits at bottom left', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await openRailMenu(page, /^Homestead$/i);
    await page.getByRole('button', { name: /^Affair$/i }).click();
    const blurb = page.locator('.homestead-blurb');
    await expect(blurb).toBeVisible();
    const box = await blurb.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (!box || !viewport) return;
    expect(box.x).toBeLessThan(viewport.width * 0.35);
    expect(box.y + box.height).toBeGreaterThan(viewport.height * 0.7);
  });

  test('homestead blurb anchors just above the district panel', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await openRailMenu(page, /^Map Layers$/i);
    await page.getByRole('button', { name: /^Rosedale$/i }).click();
    await expect(page.locator('.district-panel')).toBeVisible();
    await openRailMenu(page, /^Homestead$/i);
    await page.getByRole('button', { name: /^Affair$/i }).click();
    const gap = await page.evaluate(() => {
      const blurb = document.querySelector('.homestead-blurb') as HTMLElement | null;
      const panel = document.querySelector('.district-panel') as HTMLElement | null;
      if (!blurb || !panel) return null;
      const blurbBox = blurb.getBoundingClientRect();
      const panelBox = panel.getBoundingClientRect();
      return panelBox.top - blurbBox.bottom;
    });
    expect(gap).not.toBeNull();
    if (gap === null) return;
    expect(gap).toBeGreaterThanOrEqual(2);
    expect(gap).toBeLessThan(24);
  });

  test('hunting overlay clears only below zoom 10', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await openRailMenu(page, /^Hunting$/i);
    await page.getByRole('button', { name: /^ALL$/i }).click();
    await expect(page.locator('.icon-rail__overlay-chip')).toBeVisible();
    await page.waitForTimeout(2100); // past 2s zoom-clear suppress from hunting focus
    await jumpMapTo(page, -79.3832, 43.6532, 10.5);
    await expect(page.locator('.icon-rail__overlay-chip')).toBeVisible();
    await jumpMapTo(page, -79.3832, 43.6532, 9.8);
    await expect.poll(async () => page.locator('.icon-rail__overlay-chip').count(), {
      timeout: 5_000,
    }).toBe(0);
  });

  test('card pinch stage uses touch-action none for gestures', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Portrait phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await openRailMenu(page, /^Coteries$/i);
    await page.locator('.icon-rail__item.is-open .icon-rail__option--district').first().click();
    const stage = page.getByTestId('card-zoom-stage');
    await expect(stage).toBeVisible();
    const touchAction = await stage.evaluate((el) => getComputedStyle(el).touchAction);
    expect(touchAction).toMatch(/none/);
    const imageTouch = await page.locator('.card-modal__image').first().evaluate((el) => getComputedStyle(el).touchAction);
    expect(imageTouch).toMatch(/none/);
  });

  test('landscape sites menu stays on-screen when opened from the right', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-landscape-chromium', 'Landscape phone only');
    test.setTimeout(90_000);
    await prepareNetwork(page, testInfo);
    await page.goto('/?user=aishe');
    await waitForMap(page);
    await openRailMenu(page, /^Sites$/i);
    const geometry = await page.evaluate(() => {
      const open = document.querySelector('.icon-rail__item.is-open') as HTMLElement | null;
      const pnl = open?.querySelector('.icon-rail__panel') as HTMLElement | null;
      if (!open || !pnl) return null;
      const panelBox = pnl.getBoundingClientRect();
      return {
        left: panelBox.left,
        right: panelBox.right,
        bottom: panelBox.bottom,
        width: panelBox.width,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
    });
    expect(geometry).not.toBeNull();
    if (!geometry) return;
    expect(geometry.left).toBeGreaterThanOrEqual(-2);
    expect(geometry.right).toBeLessThanOrEqual(geometry.viewportWidth + 2);
    expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewportHeight + 2);
    expect(geometry.width).toBeLessThan(geometry.viewportWidth * 0.85);
  });
});
