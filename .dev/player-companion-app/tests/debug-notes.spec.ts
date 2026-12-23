import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createGame, publicView } from '../src/deck/engine/game';
import type { CatalogCard } from '../src/deck/engine/types';
const catalog: { cards: CatalogCard[] } = JSON.parse(readFileSync(new URL('../public/data/catalog.json', import.meta.url), 'utf8'));

async function relay(route: Route) {
  let response: Response | undefined;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      response = await fetch(route.request().url());
      break;
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 150));
    }
  }
  if (!response) throw new Error(`Unable to relay ${route.request().url()}`);
  await route.fulfill({
    status: response.status,
    contentType: response.headers.get('content-type') ?? 'application/octet-stream',
    body: Buffer.from(await response.arrayBuffer()),
  });
}

async function clearNotes(request: APIRequestContext) {
  const file = await request.get('/api/debug-notes');
  const body = await file.json() as { notes: Array<{ id: number }> };
  for (const note of body.notes) await request.delete(`/api/debug-notes?id=${note.id}`);
}

async function openNotes(page: Page) {
  await page.getByRole('button', { name: /Debug notes/ }).click();
}

test.beforeEach(async ({ page, request }) => {
  await clearNotes(request);
  await page.route('https://tiles.openfreemap.org/**', relay);
});

test('pins map and interface feedback, persists it, and displays agent replies', async ({ page, request }) => {
  test.setTimeout(60_000);
  const browserExceptions: string[] = [];
  page.on('pageerror', (error) => browserExceptions.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // Missing optional map sprites / tiles are noisy and unrelated to debug notes.
    if (/Failed to load resource|404 \(Not Found\)/i.test(text)) return;
    browserExceptions.push(text);
  });
  await page.goto('/?district=Rosedale&user=aishe');
  await expect(page.locator('.map-surface__status')).toContainText('Street map ready', { timeout: 30_000 });
  await openNotes(page);

  await page.getByRole('button', { name: 'Add note' }).click();
  const map = page.locator('.map-surface');
  const mapBox = await map.boundingBox();
  expect(mapBox).not.toBeNull();
  await page.mouse.click(mapBox!.x + mapBox!.width * 0.5, mapBox!.y + mapBox!.height * 0.45);
  await page.getByPlaceholder(/What should change here/).fill('Map note from the browser test.');
  const [mapSave] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/debug-notes') && response.request().method() === 'POST'),
    page.getByPlaceholder(/What should change here/).press('Enter'),
  ]);
  expect(mapSave.status()).toBe(201);

  await page.getByRole('button', { name: /Adding: click anywhere/ }).click();
  await page.getByRole('button', { name: 'Add note' }).click();
  // Desktop image chrome is pointer-events:none except the header/footer; pin the header.
  // Mobile still uses the text panel surface.
  const chromeHeader = page.locator('.district-chrome__header');
  const textPanel = page.locator('[data-note-surface="district-panel"]');
  const useChrome = await chromeHeader.isVisible();
  const surfaceName = useChrome ? 'district-chrome' : 'district-panel';
  const pinTarget = useChrome ? chromeHeader : textPanel;
  await expect(pinTarget).toBeVisible();
  const panelBox = await pinTarget.boundingBox();
  expect(panelBox).not.toBeNull();
  await page.mouse.click(panelBox!.x + panelBox!.width * 0.45, panelBox!.y + panelBox!.height * 0.55);
  await page.getByPlaceholder(/What should change here/).fill('Interface note from the browser test.');
  const [interfaceSave] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/debug-notes') && response.request().method() === 'POST'),
    page.getByPlaceholder(/What should change here/).press('Enter'),
  ]);
  expect(interfaceSave.status()).toBe(201);

  await expect.poll(async () => {
    const response = await request.get('/api/debug-notes');
    return response.json();
  }).toMatchObject({
    notes: [
      { id: expect.any(Number), anchor: { kind: 'map' }, context: { selectedDistrict: 'Rosedale', map: { zoom: expect.any(Number) } } },
      { id: expect.any(Number), anchor: { kind: 'interface', surface: surfaceName, x: expect.any(Number), y: expect.any(Number) } },
    ],
  });

  const current = await (await request.get('/api/debug-notes')).json() as { notes: Array<{ id: number; anchor: { kind: string } }> };
  const mapNoteId = current.notes.find((note) => note.anchor.kind === 'map')?.id;
  expect(mapNoteId).toEqual(expect.any(Number));
  const reply = await request.patch(`/api/debug-notes?id=${mapNoteId}`, { data: { reply: 'The agent reply is visible after refresh.' } });
  expect(reply.ok()).toBeTruthy();
  await page.reload();
  await expect(page.locator('.map-surface__status')).toContainText('Street map ready', { timeout: 30_000 });
  await openNotes(page);
  await page.getByRole('button', { name: 'Note 1', exact: true }).click();
  await expect(page.getByText(/The agent reply is visible after refresh/)).toBeVisible();
  expect(browserExceptions).toEqual([]);
});

test('pins Project Dashboard board and modal surfaces, then hides modal pins when closed', async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.goto('/projects?user=aishe');
  await expect(page.locator('[data-note-surface="project-dashboard"]')).toBeVisible({ timeout: 30_000 });
  await openNotes(page);

  await page.getByRole('button', { name: 'Add note' }).click();
  const board = page.locator('[data-note-surface="project-dashboard"]');
  const boardBox = await board.boundingBox();
  expect(boardBox).not.toBeNull();
  await page.mouse.click(boardBox!.x + boardBox!.width * 0.5, boardBox!.y + boardBox!.height * 0.4);
  await page.getByPlaceholder(/What should change here/).fill('Dashboard board note.');
  await page.getByPlaceholder(/What should change here/).press('Enter');

  await expect.poll(async () => {
    const response = await request.get('/api/debug-notes');
    return response.json();
  }).toMatchObject({
    notes: [
      { anchor: { kind: 'interface', surface: 'project-dashboard' }, text: 'Dashboard board note.' },
    ],
  });

  // New Project prompt is local UI — good modal surface without the worker.
  await page.getByRole('button', { name: /Adding: click anywhere/ }).click();
  await page.locator('.project-card.card-type-new').click();
  await expect(page.locator('[data-note-surface="project-modal-prompt"]')).toBeVisible();

  await page.getByRole('button', { name: 'Add note' }).click();
  const modal = page.locator('[data-note-surface="project-modal-prompt"]');
  const modalBox = await modal.boundingBox();
  expect(modalBox).not.toBeNull();
  await page.mouse.click(modalBox!.x + modalBox!.width * 0.5, modalBox!.y + modalBox!.height * 0.55);
  await page.getByPlaceholder(/What should change here/).fill('New project prompt note.');
  await page.getByPlaceholder(/What should change here/).press('Enter');

  await expect.poll(async () => {
    const response = await request.get('/api/debug-notes');
    return response.json();
  }).toMatchObject({
    notes: expect.arrayContaining([
      expect.objectContaining({
        anchor: expect.objectContaining({ kind: 'interface', surface: 'project-modal-prompt' }),
        text: 'New project prompt note.',
      }),
    ]),
  });

  const afterModal = await (await request.get('/api/debug-notes')).json() as {
    notes: Array<{ id: number; anchor: { surface?: string } }>;
  };
  const modalNoteId = afterModal.notes.find((note) => note.anchor.surface === 'project-modal-prompt')?.id;
  expect(modalNoteId).toEqual(expect.any(Number));
  await expect(page.getByRole('button', { name: 'Note 2', exact: true })).toBeVisible();

  // Leave add-mode so the close button is not swallowed by the note capture layer.
  await page.getByRole('button', { name: /Adding: click anywhere/ }).click();
  await page.locator('[data-note-surface="project-modal-prompt"] .project-modal__close').click();
  await expect(page.locator('[data-note-surface="project-modal-prompt"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Note 2', exact: true })).toHaveCount(0);
});

test('keeps a draft open when clicking away, and Cancel closes it', async ({ page }) => {
  await page.goto('/projects?user=aishe');
  await expect(page.locator('[data-note-surface="project-dashboard"]')).toBeVisible({ timeout: 30_000 });
  await openNotes(page);
  await page.getByRole('button', { name: 'Add note' }).click();
  const board = page.locator('[data-note-surface="project-dashboard"]');
  const boardBox = await board.boundingBox();
  expect(boardBox).not.toBeNull();
  await page.mouse.click(boardBox!.x + boardBox!.width * 0.4, boardBox!.y + boardBox!.height * 0.4);
  const draft = page.getByPlaceholder(/What should change here/);
  await draft.fill('Stay open until Cancel.');
  await page.mouse.click(boardBox!.x + 12, boardBox!.y + 12);
  await expect(draft).toBeVisible();
  await expect(draft).toHaveValue('Stay open until Cancel.');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(draft).toHaveCount(0);
});

test('keeps an edge note and its controls on screen, and numbers only active notes', async ({ page, request }) => {
  const url = '/projects?user=aishe';
  for (const [x, text] of [[0.94, 'Long note. '.repeat(100)], [0.55, 'Second note']] as const) {
    const response = await request.post('/api/debug-notes', { data: {
      anchor: { kind: 'interface', surface: 'project-dashboard', x, y: 0.96 },
      context: { url, viewport: { width: 1920, height: 1080 }, selectedDistrict: null },
      text,
    } });
    expect(response.ok()).toBeTruthy();
  }
  await page.goto(url);
  await openNotes(page);
  await page.getByRole('button', { name: 'Note 1', exact: true }).click();
  const note = page.locator('.debug-note-card');
  const insideViewport = () => note.evaluate((el) => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
  });
  await expect.poll(insideViewport).toBe(true);
  await page.mouse.click(page.viewportSize()!.width - 4, 4);
  await expect(note).toBeVisible();
  await note.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect.poll(insideViewport).toBe(true);
  await note.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Note 1', exact: true }).click();
  await note.getByRole('button', { name: 'Mark done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Note 2', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Note 1', exact: true })).toHaveAttribute('title', 'Second note');
  await expect(page.getByRole('button', { name: 'Completed note', exact: true })).toBeVisible();
});

test('pins the Deck of Complications board surface', async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.goto('/g/debug-notes-deck?role=player&token=test-token&user=aishe');
  await expect(page.locator('[data-note-surface="deck-board"]')).toBeVisible({ timeout: 30_000 });
  await openNotes(page);

  await page.getByRole('button', { name: 'Add note' }).click();
  const board = page.locator('[data-note-surface="deck-board"]');
  const boardBox = await board.boundingBox();
  expect(boardBox).not.toBeNull();
  await page.mouse.click(boardBox!.x + boardBox!.width * 0.5, boardBox!.y + boardBox!.height * 0.45);
  await page.getByPlaceholder(/What should change here/).fill('Deck board note.');
  await page.getByPlaceholder(/What should change here/).press('Enter');

  await expect.poll(async () => {
    const response = await request.get('/api/debug-notes');
    return response.json();
  }).toMatchObject({
    notes: [
      { anchor: { kind: 'interface', surface: 'deck-board' }, text: 'Deck board note.' },
    ],
  });

  await expect(page.getByRole('button', { name: /Adding: click anywhere|Add note/ })).toBeVisible();
  await expect(page.locator('.debug-notes__zoom')).toHaveCount(0);
});

test('opens the debug notes controls above a native deck prompt', async ({ page }) => {
  const view = publicView(createGame({
    rollId: 'local-notes', rollType: 'launch', color: 'Pink', margin: -1, playerLabel: 'Aishe',
  }, catalog.cards));
  await page.routeWebSocket(/\/parties\//, (socket) => {
    socket.send(JSON.stringify({ type: 'state', role: 'player', view: {
      ...view, prompt: {
        cardId: '', text: 'Choose one', options: [{ id: 'one', label: 'One' }],
        selectCount: 1, input: 'select', purpose: 'helper', tokens: [],
      },
    } }));
  });
  await page.goto('/g/debug-native?role=player&token=fixture&user=aishe');
  const prompt = page.getByRole('dialog', { name: 'Choose one' });
  await expect(prompt).toBeVisible();
  await prompt.getByRole('button', { name: /Debug notes/ }).click();
  await expect(prompt.getByRole('button', { name: 'Add note' })).toBeVisible();
  await expect(prompt.getByRole('button', { name: 'One', exact: true })).toBeEnabled();
});
