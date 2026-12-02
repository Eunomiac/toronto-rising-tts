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

function publicRow(store: Store, asKey: string) {
  const joinRole = asKey === "storyteller" ? "storyteller" : "player";
  const token = asKey === "storyteller" ? "st-token" : "player-token";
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
      margin: 0,
    },
    draft: store.draft,
    status: store.status,
    finalTotal: null,
    join: { role: joinRole, token },
  };
}

async function mockProjectApis(page: Page, initial?: Partial<Store>) {
  const store: Store = {
    draft: emptyProjectDraft(initial?.draft?.title ?? "Haven Watch", "aishe"),
    stage: initial?.stage ?? "draft",
    status: initial?.status ?? "open",
    ...initial,
    draft: {
      ...emptyProjectDraft(initial?.draft?.title ?? "Haven Watch", "aishe"),
      ...(initial?.draft ?? {}),
    },
  };

  await page.route("**/api/sessions?as=*", async (route: Route) => {
    const url = new URL(route.request().url());
    const asKey = url.searchParams.get("as") || "aishe";
    const sessions = [publicRow(store, asKey)];
    if (asKey === "aishe" || asKey === "storyteller") {
      sessions.push({
        id: "deck-watch",
        charKey: "rashid",
        kind: "table-roll" as never,
        stage: "complications" as never,
        subject: {
          rollId: "w",
          color: "Red",
          rollType: "test",
          playerLabel: "Watched deck",
          margin: 0,
        },
        draft: undefined as never,
        status: "open",
        finalTotal: null,
        join: { role: "observer", token: "watch-token" },
      } as never);
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sessions }),
    });
  });

  await page.route("**/api/projects", async (route: Route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = route.request().postDataJSON() as { title?: string };
    store.draft = emptyProjectDraft(body.title?.trim() || "Untitled", "aishe");
    store.stage = "draft";
    store.status = "open";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sessionId: "proj-1",
        session: publicRow(store, "aishe"),
      }),
    });
  });

  await page.route("**/api/projects/proj-1**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path.endsWith("/submit") && request.method() === "POST") {
      store.stage = "submitted";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, "aishe") }),
      });
      return;
    }
    if (path.endsWith("/approve") && request.method() === "POST") {
      store.stage = "ready";
      if (store.draft) store.draft = { ...store.draft, forReview: "" };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, "storyteller") }),
      });
      return;
    }
    if (path.endsWith("/return") && request.method() === "POST") {
      if (store.stage === "submitted" || store.stage === "for-review") store.stage = "returned";
      else if (store.stage === "ready") store.stage = "for-review";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, url.searchParams.get("role") || "player") }),
      });
      return;
    }
    if (path.endsWith("/withdraw") && request.method() === "POST") {
      store.stage = "draft";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, url.searchParams.get("role") || "player") }),
      });
      return;
    }
    if (path.endsWith("/abandon") && request.method() === "POST") {
      store.stage = "abandoned";
      store.status = "abandoned";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, "aishe") }),
      });
      return;
    }
    if (path.endsWith("/delete") && request.method() === "POST") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }
    if (request.method() === "PATCH") {
      const patch = request.postDataJSON() as Partial<ProjectDraft>;
      store.draft = { ...store.draft, ...patch };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          session: publicRow(store, url.searchParams.get("role") || "player"),
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        session: publicRow(store, url.searchParams.get("role") || "player"),
      }),
    });
  });

  await page.route("**/api/session/*/chronicle", async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(FIXTURE_SNAPSHOT),
    });
  });

  return store;
}

test.describe("Project Dashboard hub", () => {
  test("player creates a draft, submits, and clears dirty flash on mutate", async ({ page }) => {
    await mockProjectApis(page, {
      draft: emptyProjectDraft("Haven Watch", "aishe"),
      stage: "draft",
    });
    await page.addInitScript(() => {
      localStorage.removeItem("tr-projects-baseline-aishe");
    });

    await page.goto("/?session=tts-tr&user=aishe");
    const token = page.getByRole("button", { name: "Project Dashboard" });
    await expect(token).toBeVisible();
    await expect(token).toHaveClass(/project-dirty|awaiting-action/);

    await token.click();
    await expect(page.getByRole("heading", { name: "Aishe's Ambitions" })).toBeVisible();
    await expect(page.getByText("Watch", { exact: true })).toBeVisible();
    await expect(page.locator(".project-dashboard-watch-token")).toHaveCount(1);

    await page.locator("button.project-card.card-type-new").click();
    const newProjectDialog = page.getByRole("dialog", { name: "New Project" });
    await expect(newProjectDialog).toBeVisible();
    await newProjectDialog.getByLabel("Project title").fill("Second Watch");
    await newProjectDialog.getByRole("button", { name: "Begin" }).click();
    await expect(page.getByLabel("Goal")).toBeVisible();
    await page.getByLabel("Goal").fill("Secure the haven for winter");
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByRole("heading", { name: "Submitted Projects" })).toBeVisible();

    await page.getByRole("button", { name: "Back to map" }).click();
    await expect(page.getByRole("button", { name: "Project Dashboard" })).not.toHaveClass(/project-dirty/);
  });

  test("storyteller Approve moves Submitted to Ready without auto-launch", async ({ page }) => {
    const draft = {
      ...emptyProjectDraft("Haven Watch", "aishe"),
      goal: "Secure the haven",
      notes: "player notes",
      proposedStake: "Blood",
      proposedTraits: "Wits",
      proposedRewards: "Haven",
      launchNotes: "tonight",
    };
    await mockProjectApis(page, { draft, stage: "submitted" });

    await page.goto(
      "/projects?user=storyteller&session=tts-tr&token=st-token&char=aishe&focus=proj-1",
    );
    await expect(page.locator(".project-modal h2")).toHaveText("Haven Watch");
    await expect(page.getByLabel("Skill")).toContainText("awareness (3)");
    await expect(page.getByLabel("Skill")).toContainText("politics (2)");

    await page.getByLabel("Unit").selectOption("weeks");
    await page.getByLabel("Start").fill("2026-11-30");
    await page.getByLabel("Scope").fill("3");
    await page.getByLabel("Skill").selectOption("awareness");
    await page.getByLabel("Advantage").selectOption("Resources");
    await page.getByLabel("Rewards", { exact: true }).fill("Major Influence in the Ward");
    await expect(page.getByRole("button", { name: "Approve" })).toBeEnabled();
    await page.getByRole("button", { name: "Approve" }).click();

    await expect(page.getByRole("heading", { name: "Submitted Projects" })).toBeVisible();
    await expect(page.locator("button.project-card.card-type-roll")).toBeVisible();
    await expect(page.getByText("Dice roller coming next")).toHaveCount(0);
  });

  test("Withdraw and Return smoke on Ready", async ({ page }) => {
    const draft = {
      ...emptyProjectDraft("Ready Project", "aishe"),
      goal: "G",
      incrementUnit: "weeks" as const,
      startDate: { year: 2026, month: 11, day: 30 },
      scope: 3,
      difficulty: 5,
      launchSkill: "politics",
      launchAdvantage: "Resources",
      rewards: "Dots",
    };
    await mockProjectApis(page, { draft, stage: "ready" });

    await page.goto("/projects?user=aishe&session=tts-tr&focus=proj-1");
    await expect(page.getByRole("button", { name: "Launch" })).toBeVisible();
    await page.getByRole("button", { name: "Launch" }).click();
    await expect(page.getByText("Dice roller coming next")).toBeVisible();
    await page.locator(".project-modal").getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Withdraw" }).click();
    await expect(page.getByRole("heading", { name: "Draft Projects" })).toBeVisible();
  });

  test("storyteller chronicle inspector shows the fixture snapshot", async ({ page }) => {
    await page.route("**/api/sessions?as=*", async (route: Route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ sessions: [] }),
      });
    });
    await page.route("**/api/session/*/chronicle", async (route: Route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(FIXTURE_SNAPSHOT),
      });
    });

    await page.goto("/chronicle?session=tts-tr&user=storyteller");
    await expect(page.getByRole("heading", { name: "Chronicle snapshot" })).toBeVisible();
    await expect(page.getByText("Present day:")).toContainText("2026-11-30");
    await expect(page.getByText("aishe · Ravnos")).toBeVisible();
    await expect(page.getByText(/Skills:.*awareness 3/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Project Dashboard" })).toBeVisible();
  });
});
