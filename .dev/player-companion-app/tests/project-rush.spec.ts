import { expect, test, type Page, type Route } from "@playwright/test";
import { emptyProjectDraft, type ProjectDraft, type SessionStage } from "../worker/sessions";

const FIXTURE_SNAPSHOT = {
  schemaVersion: 1,
  sessionCode: "tts-tr",
  updatedAt: "2026-11-30T12:00:00.000Z",
  source: "offline",
  presentDay: { year: 2026, month: 11, day: 30 },
  sources: [
    { key: "aishe", label: "Aishe", color: "Pink" },
    { key: "coterie", label: "Coterie" },
  ],
  pcs: {
    aishe: {
      skills: { awareness: 3, politics: 2 },
      clan: "Ravnos",
      convictions: [],
      disciplines: [],
      beastDebilitation: [],
      touchstones: [],
      domainControl: [],
    },
  },
  coterie: { domainControl: [] },
  advantages: {
    aishe: [{ name: "Resources", focus: "", label: "Resources", free: 2 }],
  },
  projects: [],
  compulsions: { clans: {}, names: [] },
  chronicleTenets: {},
};

type Store = {
  draft: ProjectDraft;
  stage: SessionStage;
  status: "open" | "finished" | "abandoned";
};

function publicRow(store: Store) {
  return {
    id: "proj-1",
    charKey: "aishe",
    kind: "project-launch" as const,
    stage: store.stage,
    subject: {
      rollId: "",
      color: "",
      rollType: "project-launch",
      playerLabel: "Aishe",
      margin: 1,
      result: "Win",
    },
    draft: store.draft,
    status: store.status,
    finalTotal: 1,
    join: { role: "player" as const, token: "player-token" },
  };
}

async function mockRushProject(page: Page, dieMode: "ok" | "fail" = "ok") {
  const store: Store = {
    stage: "ongoing",
    status: "open",
    draft: {
      ...emptyProjectDraft("Haven Watch", "aishe"),
      startDate: { year: 2026, month: 11, day: 30 },
      incrementUnit: "weeks",
      incrementNum: 1,
      projectDie: 4,
      reviewLaunchOutcome: {
        dice: [], pairedCrit: [], poolSize: 4, difficulty: 3, successes: 4, tens: 0,
        margin: 1, label: "Win", hasCriticalPair: false,
      },
    },
  };

  await page.route("**/api/sessions?as=*", async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sessions: [publicRow(store)] }),
    });
  });
  await page.route("**/api/session/*/chronicle", async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(FIXTURE_SNAPSHOT),
    });
  });
  await page.route("**/api/projects/proj-1**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/rush-record-goal") && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { goal?: NonNullable<ProjectDraft["rushAttempt"]>["goal"] };
      store.draft = {
        ...store.draft,
        rushAttempt: {
          rusherKey: "aishe",
          modifier: 0,
          goal: body.goal ?? null,
          die: null,
          delta: null,
          kind: null,
          originalEndDate: store.draft.startDate,
          newEndDate: null,
          originalDie: null,
          newDie: null,
          completedOn: null,
        },
      };
    } else if (path.endsWith("/rush-record-die") && route.request().method() === "POST") {
      if (dieMode === "fail") {
        await new Promise((resolve) => setTimeout(resolve, 800));
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ error: "The chronicle present day is required to settle a Rush." }),
        });
        return;
      }
      const body = route.request().postDataJSON() as { die?: NonNullable<ProjectDraft["rushAttempt"]>["die"] };
      const goal = store.draft.rushAttempt?.goal;
      const die = body.die ?? null;
      const delta = (goal?.successes ?? 0) - (die?.successes ?? 0);
      store.draft = {
        ...store.draft,
        rushAttempt: {
          rusherKey: "aishe",
          modifier: 0,
          goal: goal ?? null,
          die,
          delta,
          kind: delta === 0 ? "tie" : delta < 0 ? "failWin" : "advance",
          originalEndDate: store.draft.startDate,
          newEndDate: store.draft.startDate,
          originalDie: 4,
          newDie: delta > 0 ? 3 : 4,
          completedOn: null,
        },
      };
    } else if (path.endsWith("/rush-confirm") && route.request().method() === "POST") {
      store.draft = {
        ...store.draft,
        rushDieBonus: (store.draft.rushDieBonus ?? 0) + 1,
        rushAttempt: store.draft.rushAttempt
          ? { ...store.draft.rushAttempt, confirmed: true }
          : null,
      };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ session: publicRow(store) }),
    });
  });
}

test("owner Rush opens the Goal and Project Die overlay", async ({ page }) => {
  await mockRushProject(page);
  await page.goto("/projects?user=aishe&session=tts-tr&focus=proj-1");
  await expect(page.getByRole("button", { name: "Rush" })).toBeVisible();
  await page.getByRole("button", { name: "Rush" }).click();
  const rush = page.locator('[data-note-surface="project-modal-rush-roll"]');
  await expect(rush).toBeVisible();
  await expect(rush.getByText("Roll to Rush")).toBeVisible();
  await rush.locator(".launch-roll__tray").click();
  await expect(rush.getByText(/success/)).toBeVisible({ timeout: 10_000 });
  await expect(rush.getByRole("button", { name: "Confirm" })).toBeVisible({ timeout: 20_000 });
  await rush.getByRole("button", { name: "Confirm" }).click();
  await expect(rush).toHaveCount(0);
  await page.getByRole("button", { name: /Haven Watch/ }).click();
  await expect(page.getByRole("button", { name: "Rush +1" })).toBeVisible();
});

test.describe("animated Rush overlay", () => {
  test.use({ reducedMotion: "no-preference" });

  test("owner Rush still reaches Confirm with motion enabled", async ({ page }) => {
    await mockRushProject(page);
    await page.goto("/projects?user=aishe&session=tts-tr&focus=proj-1");
    await expect(page.getByRole("button", { name: "Rush" })).toBeVisible();
    await page.getByRole("button", { name: "Rush" }).click();
    const rush = page.locator('[data-note-surface="project-modal-rush-roll"]');
    await expect(rush.locator(".launch-roll__tray-particles")).toHaveAttribute("src", "/assets/red-particle-loop.webp");
    await rush.locator(".launch-roll__tray").click();
    await expect(rush.getByText(/success/)).toBeVisible({ timeout: 10_000 });
    await expect(rush.getByText("Rolling the Project Die")).toBeVisible({ timeout: 12_000 });
    await expect(rush.getByRole("button", { name: "Confirm" })).toHaveCount(0);
    await expect(rush.getByText(/success/)).toBeVisible({ timeout: 8_000 });
    await expect(rush.getByRole("button", { name: "Confirm" })).toHaveCount(0);
    await expect(rush.getByRole("button", { name: "Confirm" })).toBeVisible({ timeout: 12_000 });
    await expect(rush.locator(".launch-roll__die")).not.toHaveCount(0);
  });
});

test("a failed Project Die save keeps the dice and shows the error", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockRushProject(page, "fail");
  await page.goto("/projects?user=aishe&session=tts-tr&focus=proj-1");
  await expect(page.getByRole("button", { name: "Rush" })).toBeVisible();
  await page.getByRole("button", { name: "Rush" }).click();
  const rush = page.locator('[data-note-surface="project-modal-rush-roll"]');
  await rush.locator(".launch-roll__tray").click();
  await expect(rush.getByText(/success/)).toBeVisible({ timeout: 10_000 });
  await expect(rush.getByText("Rolling the Project Die")).toBeVisible({ timeout: 12_000 });
  await expect(rush.getByText("Could not settle this Rush")).toBeVisible({ timeout: 20_000 });
  await expect(rush.getByText("The chronicle present day is required to settle a Rush.")).toBeVisible();
  await expect(rush.locator(".launch-roll__die")).not.toHaveCount(0);
  await expect(rush.getByText("No dice in the pool.")).toHaveCount(0);
  await expect(rush.getByText("Rush settled")).toHaveCount(0);
  await expect(rush.getByRole("button", { name: "Confirm" })).toHaveCount(0);
  await page.waitForTimeout(3500);
  await expect(rush.getByText("Could not settle this Rush")).toBeVisible();
  await expect(rush.locator(".launch-roll__die")).not.toHaveCount(0);
});
