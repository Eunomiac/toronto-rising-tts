import { expect, test, type Page, type Route } from '@playwright/test';

type LibrarySession = {
  id: string;
  charKey: 'aishe' | 'blackCaesar' | 'fomorach' | 'lordLucien' | 'rashid';
  kind: 'table-roll';
  stage: 'complications';
  subject: {
    rollId: string;
    color: string;
    rollType: string;
    playerLabel: string;
    margin: number;
    result?: string;
  };
  deckRoomId: string;
  status: 'open' | 'finished';
  finalTotal: number | null;
  join: { role: 'player' | 'observer'; token: string };
};

async function mockSessions(
  page: Page,
  options: {
    byCharacter?: Partial<Record<LibrarySession['charKey'], LibrarySession[]>>;
    roomStates?: Record<string, { mode?: string; ended?: boolean }>;
  } = {},
) {
  await page.route('**/api/sessions?as=*', async (route: Route) => {
    const url = new URL(route.request().url());
    const asKey = url.searchParams.get('as') as LibrarySession['charKey'] | null;
    const sessions = asKey ? options.byCharacter?.[asKey] ?? [] : [];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ sessions }),
    });
  });

  await page.route('**/parties/game-room/*/state', async (route: Route) => {
    const url = new URL(route.request().url());
    const roomId = url.pathname.split('/').at(-2) ?? '';
    const state = options.roomStates?.[roomId] ?? { mode: 'select', ended: false };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(state),
    });
  });
}

function buildSession(
  id: string,
  charKey: LibrarySession['charKey'],
  join: LibrarySession['join'],
  extras: Partial<LibrarySession> = {},
): LibrarySession {
  return {
    id,
    charKey,
    kind: 'table-roll',
    stage: 'complications',
    subject: {
      rollId: `${id}-roll`,
      color: 'Pink',
      rollType: 'test',
      playerLabel: `${charKey} roll`,
      margin: -1,
    },
    deckRoomId: id,
    status: 'open',
    finalTotal: null,
    join,
    ...extras,
  };
}

test.describe('mobile companion flows', () => {
  test('switching characters keeps the session code on mobile', async ({ page }) => {
    await mockSessions(page);
    await page.goto('/?session=tts-tr&user=aishe');

    await page.getByRole('button', { name: 'Games' }).click();
    await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
    await page.getByRole('button', { name: 'Switch character' }).click();

    await expect(page.getByRole('heading', { name: 'Toronto Rising' })).toBeVisible();
    await expect(page).toHaveURL(/\/\?session=tts-tr$/);

    await page.getByLabel('Character').selectOption('rashid');
    await page.getByRole('button', { name: 'Enter' }).click();

    await expect(page).toHaveURL(/\/\?session=tts-tr&user=rashid$/);
    await expect(page.getByRole('button', { name: 'Games' })).toBeVisible();
  });

  test('mobile library keeps your games first and uses full-width tap targets', async ({ page }) => {
    const aisheFinished = buildSession(
      'owned-finished',
      'aishe',
      { role: 'player', token: 'token-owned-finished' },
      { status: 'finished', finalTotal: 2, subject: { rollId: 'f', color: 'Pink', rollType: 'test', playerLabel: 'Finished deck', margin: 1 } },
    );
    const aisheOpen = buildSession(
      'owned-open',
      'aishe',
      { role: 'player', token: 'token-owned-open' },
      { subject: { rollId: 'o', color: 'Pink', rollType: 'test', playerLabel: 'Open deck', margin: -2 } },
    );
    const rashidOpen = buildSession(
      'watch-open',
      'rashid',
      { role: 'observer', token: 'token-watch-open' },
      { subject: { rollId: 'w', color: 'Red', rollType: 'test', playerLabel: 'Watched deck', margin: 0 } },
    );

    await mockSessions(page, {
      byCharacter: {
        aishe: [rashidOpen, aisheFinished, aisheOpen],
      },
    });

    await page.goto('/library?session=tts-tr&user=aishe');
    await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();

    const rows = page.locator('.companion-library li');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Your game');
    await expect(rows.nth(0)).toContainText('Finished deck');
    await expect(rows.nth(0)).toContainText('finished');
    await expect(rows.nth(1)).toContainText('Your game');
    await expect(rows.nth(1)).toContainText('Open deck');
    await expect(rows.nth(2)).toContainText("Rashid's game");
    await expect(rows.nth(2)).toContainText('Watched deck');

    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    const buttons = rows.getByRole('button');
    for (let i = 0; i < 3; i += 1) {
      const box = await buttons.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual((viewport?.width ?? 0) + 1);
      expect(box!.height).toBeGreaterThanOrEqual(40);
    }
  });

  test('the Games token highlights elegantly under reduced motion when the player can act', async ({ page }) => {
    await mockSessions(page, {
      byCharacter: {
        aishe: [
          buildSession('needs-player', 'aishe', { role: 'player', token: 'token-needs-player' }),
          buildSession('watch-only', 'rashid', { role: 'observer', token: 'token-watch-only' }),
        ],
      },
      roomStates: {
        'needs-player': { mode: 'stop', ended: false },
        'watch-only': { mode: 'stop', ended: false },
      },
    });

    await page.goto('/?session=tts-tr&user=aishe');
    const games = page.getByRole('button', { name: 'Games' });
    await expect(games).toBeVisible();
    await expect(games).toHaveClass(/awaiting-action/);

    const motion = await games.locator('.companion-token__indicator').evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        animationName: style.animationName,
        fill: style.fill,
        filter: style.filter,
      };
    });

    expect(motion.animationName).toBe('none');
    // Peak awaiting-action color + shaped glow held steady under reduced motion.
    expect(motion.fill).toMatch(/rgb\(\s*255,\s*240,\s*144\s*\)|#fff090/i);
    expect(motion.filter).toMatch(/drop-shadow/);
  });
});
