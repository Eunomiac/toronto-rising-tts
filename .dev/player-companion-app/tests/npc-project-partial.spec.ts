import { expect, test, type Page } from "@playwright/test";
import {
  buildNpcPartialPlayerUi,
  draftFromNpcPartialPresentation,
  emptyNpcPartialPresentation,
  type NpcPartialPresentation,
} from "../worker/npcPartialPresentation";
import { emptyProjectDraft } from "../worker/sessions";

const SNAPSHOT = {
  schemaVersion: 1,
  sessionCode: "tts-tr",
  updatedAt: "2026-11-30T12:00:00.000Z",
  source: "offline",
  presentDay: { year: 2026, month: 11, day: 30 },
  sources: [{ key: "aishe", label: "Aishe", color: "Pink" }, { key: "coterie", label: "Coterie" }],
  pcs: {},
  coterie: { domainControl: [] },
  advantages: {},
  projects: [],
  compulsions: { clans: {}, names: [] },
  chronicleTenets: {},
};

const npcDraft = {
  ...emptyProjectDraft("Real Title", null),
  goal: "Real goal",
  rewards: "Real rewards",
  scope: 2,
  incrementUnit: "weeks" as const,
  incrementNum: 3,
};

const partialFace: NpcPartialPresentation = {
  ...emptyNpcPartialPresentation(),
  title: "Cover Story",
  goal: "Quietly buy the docks",
  rewards: "A harbor foothold",
  startDateText: "2026-11-01",
};

function npcRow(role: "player" | "storyteller") {
  const playerUi = buildNpcPartialPlayerUi(partialFace, npcDraft, "aishe");
  return {
    id: "npc-1",
    charKey: "npc",
    kind: "project-launch",
    stage: "ongoing",
    ownerKind: "npc",
    npcOwnerLabel: "Black Caesar",
    subject: { rollId: "", color: "", rollType: "project-launch", playerLabel: role === "player" ? "Cover Story" : "Real Title", margin: 0 },
    draft: role === "player" ? draftFromNpcPartialPresentation(npcDraft, partialFace, "aishe") : npcDraft,
    status: "open",
    finalTotal: null,
    visibilityByPc: { aishe: "PARTIAL" },
    join: { role, token: role === "storyteller" ? "st-token" : "player-token" },
    ...(role === "player" ? { partialPlayerUi: playerUi } : { partialPresentation: partialFace }),
  };
}

async function mockApis(page: Page) {
  await page.route("**/api/sessions?as=*", async (route) => {
    const as = new URL(route.request().url()).searchParams.get("as");
    await route.fulfill({ json: { sessions: [npcRow(as === "storyteller" ? "storyteller" : "player")] } });
  });
  await page.route("**/api/session/*/chronicle", (route) => route.fulfill({ json: SNAPSHOT }));
  await page.route("**/api/projects/npc-1**", (route) => route.fulfill({ json: { session: npcRow("storyteller") } }));
}

test.describe("NPC Project Partial Visibility face", () => {
  test("player sees a compact NPC card and a white-chrome modal without the Rewards heading", async ({ page }) => {
    await mockApis(page);
    await page.goto("/projects?user=aishe");
    const card = page.locator(".project-card.project-card--npc");
    await expect(card).toBeVisible();
    await expect(card.locator(".project-card-top-banner")).toBeHidden();
    await card.click();
    const modal = page.locator(".project-modal.project-modal--npc");
    await expect(modal).toBeVisible();
    await expect(modal.locator(".project-ready-rewards-text")).toHaveText("A harbor foothold");
    await expect(modal.locator(".project-ready-rewards-heading")).toHaveCount(0);
    await expect(modal.locator(".project-ready-dates--single .project-ready-date-start")).toBeVisible();
  });

  test("the NPC section is titled Pulse of the City and hugs the right edge", async ({ page }) => {
    await mockApis(page);
    await page.goto("/projects?user=aishe");
    const section = page.locator(".project-dashboard-section-known-npc");
    await expect(section.getByRole("heading", { name: "Pulse of the City" })).toBeVisible();
    const viewport = page.viewportSize()!;
    const card = await section.locator(".project-card--npc").boundingBox();
    // The h2 is a full-width block, so measure where its text actually sits.
    const headingTextRight = await section.locator("h2").evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().right;
    });
    expect(card!.x + card!.width).toBeGreaterThan(viewport.width * 0.8);
    expect(headingTextRight).toBeGreaterThan(viewport.width * 0.8);
  });

  test("Storyteller toggles the Rewards heading and previews the player's view", async ({ page }) => {
    await mockApis(page);
    await page.goto("/projects?user=storyteller&token=st-token&char=aishe");
    await page.locator(".project-card").first().click();
    await page.getByRole("button", { name: "Edit Partial Visibility Data" }).click();
    const toggle = page.getByRole("button", { name: "Rewards", exact: true });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const preview = page.locator(".project-npc-preview .project-modal--npc");
    await expect(preview).toBeVisible();
    await expect(preview.locator(".project-ready-rewards-heading")).toHaveCount(0);
    await page.mouse.click(5, 5);
    await expect(preview).toHaveCount(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(preview.locator(".project-ready-rewards-heading")).toBeVisible();
    await preview.locator(".project-ready-goal").click();
    await expect(preview).toHaveCount(0);
  });
});
