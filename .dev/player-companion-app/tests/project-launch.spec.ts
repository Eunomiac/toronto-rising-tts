import { expect, test, type Page, type Route } from "@playwright/test";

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

type Draft = {
  goal: string;
  title: string;
  increment: string;
  scope: number | null;
  startDate: { year: number; month: number; day: number } | null;
  launchSkill: string;
  launchAdvantage: string;
  difficulty: number | null;
  contributors: number;
};

async function mockProjectApis(page: Page, draft: Draft, stage: "goal" | "open" = "goal") {
  let current = { ...draft };
  let currentStage = stage;

  await page.route("**/api/sessions?as=*", async (route: Route) => {
    const url = new URL(route.request().url());
    const asKey = url.searchParams.get("as");
    const joinRole = asKey === "storyteller" ? "storyteller" : "player";
    const token = asKey === "storyteller" ? "st-token" : "player-token";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sessions: [{
          id: "proj-1",
          charKey: "aishe",
          kind: "project-launch",
          stage: currentStage,
          subject: {
            rollId: "",
            color: "",
            rollType: "project-launch",
            playerLabel: "Aishe",
            margin: 0,
          },
          draft: current,
          status: "open",
          finalTotal: null,
          join: { role: joinRole, token },
        }],
      }),
    });
  });

  await page.route("**/api/projects", async (route: Route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = route.request().postDataJSON() as { goal?: string };
    current = {
      goal: body.goal ?? "",
      title: "",
      increment: "",
      scope: null,
      startDate: null,
      launchSkill: "",
      launchAdvantage: "",
      difficulty: null,
      contributors: 1,
    };
    currentStage = "goal";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sessionId: "proj-1",
        playerUrl: "/project/proj-1?role=player&token=player-token",
        stUrl: "/project/proj-1?role=storyteller&token=st-token",
        session: {
          id: "proj-1",
          charKey: "aishe",
          kind: "project-launch",
          stage: "goal",
          subject: {
            rollId: "",
            color: "",
            rollType: "project-launch",
            playerLabel: "Aishe",
            margin: 0,
          },
          draft: current,
          status: "open",
          finalTotal: null,
          join: { role: "player", token: "player-token" },
        },
      }),
    });
  });

  await page.route("**/api/projects/proj-1**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/open-roll") && request.method() === "POST") {
      currentStage = "open";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          session: {
            id: "proj-1",
            charKey: "aishe",
            kind: "project-launch",
            stage: "open",
            subject: {
              rollId: "",
              color: "",
              rollType: "project-launch",
              playerLabel: "Aishe",
              margin: 0,
            },
            draft: current,
            status: "open",
            finalTotal: null,
            join: { role: "storyteller", token: "st-token" },
          },
        }),
      });
      return;
    }
    if (request.method() === "PATCH") {
      const patch = request.postDataJSON() as Partial<Draft>;
      current = { ...current, ...patch };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          session: {
            id: "proj-1",
            charKey: "aishe",
            kind: "project-launch",
            stage: currentStage,
            subject: {
              rollId: "",
              color: "",
              rollType: "project-launch",
              playerLabel: "Aishe",
              margin: 0,
            },
            draft: current,
            status: "open",
            finalTotal: null,
            join: { role: "storyteller", token: "st-token" },
          },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        session: {
          id: "proj-1",
          charKey: "aishe",
          kind: "project-launch",
          stage: currentStage,
          subject: {
            rollId: "",
            color: "",
            rollType: "project-launch",
            playerLabel: "Aishe",
            margin: 0,
          },
          draft: current,
          status: "open",
          finalTotal: null,
          join: {
            role: url.searchParams.get("role") === "storyteller" ? "storyteller" : "player",
            token: url.searchParams.get("token") || "player-token",
          },
        },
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
}

test.describe("Project Launch U7", () => {
  test("player starts a project and edits the goal without flashing from the library", async ({ page }) => {
    await mockProjectApis(page, {
      goal: "",
      title: "",
      increment: "",
      scope: null,
      startDate: null,
      launchSkill: "",
      launchAdvantage: "",
      difficulty: null,
      contributors: 1,
    });

    await page.goto("/library?session=tts-tr&user=aishe");
    await expect(page.getByRole("heading", { name: "Games" })).toBeVisible();
    await page.getByPlaceholder("What are you trying to accomplish?").fill("Secure the haven");
    await page.getByRole("button", { name: "Start project" }).click();
    await expect(page).toHaveURL(/\/project\/proj-1/);
    await expect(page.getByRole("heading", { name: "Secure the haven" })).toBeVisible();
    await page.getByLabel("Goal").fill("Secure the haven for winter");
    await page.getByLabel("Goal").blur();
  });

  test("storyteller form binds skills from the chronicle fixture and Open Roll locks", async ({ page }) => {
    await mockProjectApis(page, {
      goal: "Secure the haven",
      title: "",
      increment: "",
      scope: null,
      startDate: null,
      launchSkill: "",
      launchAdvantage: "",
      difficulty: null,
      contributors: 1,
    });

    await page.goto("/project/proj-1?role=storyteller&token=st-token&user=storyteller&session=tts-tr");
    await expect(page.getByRole("heading", { name: "Secure the haven" })).toBeVisible();
    await expect(page.getByLabel("Launch skill")).toContainText("awareness");
    await expect(page.getByLabel("Launch skill")).toContainText("politics");

    await page.getByLabel("Title").fill("Haven Watch");
    await page.getByLabel("Increment").fill("week");
    await page.getByLabel("Scope").fill("3");
    await page.getByLabel("Launch skill").selectOption("awareness");
    await page.getByLabel("Difficulty").fill("5");
    await page.getByRole("button", { name: "Save fields" }).click();
    await page.getByRole("button", { name: "Open Roll" }).click();
    await expect(page.getByText("Goal and title are locked")).toBeVisible();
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
  });

  test("empty chronicle store leaves launch skill list empty", async ({ page }) => {
    await mockProjectApis(page, {
      goal: "Empty store",
      title: "",
      increment: "",
      scope: null,
      startDate: null,
      launchSkill: "",
      launchAdvantage: "",
      difficulty: null,
      contributors: 1,
    });
    await page.route("**/api/session/*/chronicle", async (route: Route) => {
      await route.fulfill({ status: 404, body: "missing" });
    });

    await page.goto("/project/proj-1?role=storyteller&token=st-token&user=storyteller&session=tts-tr");
    await expect(page.getByText(/Chronicle snapshot empty/)).toBeVisible();
    const skill = page.getByLabel("Launch skill");
    await expect(skill.locator("option")).toHaveCount(1);
  });
});
