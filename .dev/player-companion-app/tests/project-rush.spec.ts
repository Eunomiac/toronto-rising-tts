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

async function mockRushProject(page: Page) {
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
      store.draft = { ...store.draft, rushAttempt: null };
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
  await expect(rush.getByRole("button", { name: "Confirm" })).toBeVisible({ timeout: 12_000 });
  await rush.getByRole("button", { name: "Confirm" }).click();
  await expect(rush).toHaveCount(0);
});
