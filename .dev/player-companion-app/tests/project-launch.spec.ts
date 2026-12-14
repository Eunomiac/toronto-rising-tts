import { expect, test, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { emptyProjectDraft, type ProjectDraft, type SessionStage, type StorytellerNotice } from "../worker/sessions";
import { patchProjectStake } from "../worker/projectStake";
import { createGame, discardCard, publicView } from "../src/deck/engine/game";
import type { CatalogCard } from "../src/deck/engine/types";
import { faceForValue, scoreLaunchRoll } from "../src/launchRoll";
import { recordDeckMove } from "../src/deck/engine/motionSteps";
const catalog: { cards: CatalogCard[] } = JSON.parse(readFileSync(new URL("../public/data/catalog.json", import.meta.url), "utf8"));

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
  notices?: StorytellerNotice[];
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
    ...(asKey === "storyteller" ? { storytellerNotices: store.notices } : {}),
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
        deckRoomId: "watch-fixture",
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

    if (path.includes("/notices/") && request.method() === "DELETE") {
      expect(request.headers()["x-project-token"]).toBe("st-token");
      const id = path.split("/").at(-1);
      store.notices = store.notices?.filter((notice) => notice.id !== id);
      await route.fulfill({ json: { ok: true } });
      return;
    }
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
    if (path.endsWith("/step-back") && request.method() === "POST") {
      if (store.stage === "stake" || store.stage === "ongoing" || store.status === "finished") {
        store.stage = store.stage === "stake" ? "ready" : "stake";
        store.status = "open";
        if (store.draft) store.draft = { ...store.draft, launchOutcome: null };
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, "storyteller") }),
      });
      return;
    }
    if (path.endsWith("/replace") && request.method() === "POST") {
      const body = request.postDataJSON() as { draft?: ProjectDraft; stage?: SessionStage };
      if (body.draft) store.draft = { ...store.draft, ...body.draft };
      if (body.stage) store.stage = body.stage;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, "storyteller") }),
      });
      return;
    }
    if (path.includes("/queue/") && request.method() === "DELETE") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ session: publicRow(store, "storyteller") }),
      });
      return;
    }
    if (request.method() === "PATCH") {
      const patch = request.postDataJSON() as Record<string, unknown>;
      const role = url.searchParams.get("role");
      const nestedDraft = patch.draft != null && typeof patch.draft === "object" && !Array.isArray(patch.draft)
        ? patch.draft as Record<string, unknown>
        : null;
      // Mirror worker: stake-board only when not an Admin full-draft save.
      const stakeBoardOnly = store.stage === "stake"
        && nestedDraft == null
        && typeof patch.goal !== "string"
        && typeof patch.title !== "string"
        && (patch.stakeRows !== undefined || patch.latePc !== undefined || patch.lateNpc !== undefined);
      if (stakeBoardOnly) {
        const result = patchProjectStake(store.draft, "aishe", patch, role === "storyteller", role === "player" || role === "storyteller");
        if ("error" in result) {
          await route.fulfill({ status: 400, json: result });
          return;
        }
        store.draft = result.draft;
      } else {
        const draftPatch = nestedDraft ?? patch;
        store.draft = { ...store.draft, ...draftPatch } as ProjectDraft;
      }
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
  test("the Storyteller can open a notice's project and hold to delete the notice", async ({ page }) => {
    const notice = {
      id: "follow-up", player: "aishe" as const, project: "proj-1", createdAt: 1,
      notice: "Create or reveal an NPC Project to Aishe.",
    };
    await mockProjectApis(page, { stage: "ongoing", notices: [notice] });
    await page.goto("/projects?user=storyteller");
    const toast = page.getByRole("button", { name: /Notice for Aishe Tache/ });
    await toast.click();
    const details = page.getByRole("dialog", { name: "Aishe Tache" });
    await expect(details.getByText(notice.notice)).toBeVisible();
    await details.getByRole("link", { name: "Haven Watch" }).click();
    await expect(page.getByRole("heading", { name: "Haven Watch", level: 2, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await toast.click();
    const remove = details.getByRole("button", { name: "Delete", exact: true });
    await remove.focus();
    await page.keyboard.press("Enter");
    await expect(details).toBeVisible();
    await page.keyboard.down("Enter");
    await expect(toast).toHaveCount(0);
    await page.keyboard.up("Enter");
    await page.reload();
    await expect(toast).toHaveCount(0);
  });

  test("deck prompts show the source card and confirm exactly the requested choices", async ({ page }) => {
    const game = createGame({ rollId: "ui-prompt", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe" }, catalog.cards);
    const source = game.cards[game.slots[1]!]!;
    source.up = true;
    source.enhanced = true;
    const view = publicView(game);
    const answers: string[] = [];
    await page.routeWebSocket(/\/parties\//, (socket) => {
      const send = (text: string, input: "text" | "select", selectCount: number) => socket.send(JSON.stringify({
        type: "state", role: "player", view: { ...view, prompt: {
          cardId: source.publicId, purpose: "fill", text, input, selectCount, tokens: [],
          options: input === "text" ? [] : ["First", "Second", "Third"].map((value) => ({ id: value, label: value })),
        } },
      }));
      send("Name the contact.", "text", 1);
      socket.onMessage((data) => {
        const answer = JSON.parse(String(data)).intent?.text;
        if (typeof answer !== "string") return;
        answers.push(answer);
        if (answers.length === 1) send("Choose two leads.", "select", 2);
        else socket.send(JSON.stringify({ type: "state", role: "player", view }));
      });
    });
    await page.goto("/g/prompt-test?role=player&token=fixture&user=aishe");
    const textPrompt = page.getByRole("dialog", { name: "Name the contact." });
    await expect(textPrompt.locator(".deck-player-prompt__body")).toHaveCSS("row-gap", "4px");
    await expect(textPrompt.getByRole("img")).toHaveAttribute("src", /_enhanced\.webp$/);
    await expect(textPrompt.getByRole("button", { name: "OK" })).toBeDisabled();
    await page.evaluate(() => {
      window.CCLib.FlashCard = async (slot) => {
        document.body.dataset.promptFlash = String(slot);
        await new Promise((resolve) => window.addEventListener("finish-prompt-flash", resolve, { once: true }));
      };
    });
    await textPrompt.getByRole("textbox").fill("Alex");
    await textPrompt.getByRole("button", { name: "OK" }).click();
    const choices = page.getByRole("dialog", { name: "Choose two leads." });
    await expect(page.locator("body")).toHaveAttribute("data-prompt-flash", "1");
    await expect(choices).toBeHidden();
    await page.evaluate(() => window.dispatchEvent(new Event("finish-prompt-flash")));
    const third = choices.getByRole("button", { name: "Third" });
    await third.hover();
    await expect(third).toHaveCSS("color", "rgb(240, 223, 160)");
    await third.click();
    await expect(third).toHaveCSS("color", "rgb(0, 0, 0)");
    await expect(third).toHaveCSS("background-color", "rgb(240, 223, 160)");
    await expect(choices.getByRole("button", { name: "OK" })).toBeDisabled();
    await choices.getByRole("button", { name: "First" }).click();
    await expect(choices.getByRole("button", { name: "Second" })).toBeDisabled();
    await choices.getByRole("button", { name: "OK" }).click();
    await expect(choices).toHaveCount(0);
    expect(answers).toEqual(["Alex", "Third\nFirst"]);
  });

  test("Stake keeps each selected Advantage available only once", async ({ page }) => {
    const draft = { ...emptyProjectDraft("Haven Watch", "aishe"), scope: 2, goal: "Watch the haven", otherContributors: ["Contact"] };
    const store = await mockProjectApis(page, { draft, stage: "stake" });
    await page.goto("/projects?user=aishe&focus=proj-1");
    const modal = page.locator('[data-note-surface="project-modal-stake"]');
    const select = modal.getByRole("combobox", { name: "Add advantage stake" });
    await expect(modal.locator(".project-modal__body")).toHaveCSS("row-gap", "4px");
    await expect(modal.locator(".project-ready-goal")).toHaveCSS("margin-bottom", "2.4px");
    await expect(modal.locator(".project-stake-meter")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(modal.locator(".project-stake-meter__min-value")).toHaveCSS("font-size", "40px");
    await expect(select).toHaveCSS("min-height", "24px");
    await expect(modal.locator(".project-stake-meter__min-value")).toHaveText("3");
    await expect(modal.locator(".project-stake-meter__min-label")).toHaveText("Required:");
    await expect(modal.locator(".project-stake-meter__min-label")).toHaveCSS("font-size", "16px");
    await expect(modal.locator(".project-stake-meter__committed-value")).toHaveCSS("top", "-2px");
    await expect(modal.locator(".project-stake-meter__committed-value")).toHaveCSS("color", "rgb(0, 0, 0)");
    await expect(modal.locator(".project-ready-rewards-heading")).toHaveText(["Stake", "Contributors"]);
    const footer = modal.locator("footer.project-modal__actions");
    await expect(footer.getByRole("status")).toHaveText("Stake 3 more Advantage dots");
    await expect(footer.getByRole("status")).toHaveCSS("color", "rgb(255, 0, 0)");
    await expect(modal.locator(".project-stake-contributors__list")).toHaveCSS("padding-left", "32px");
    await expect(footer).toHaveCSS("min-height", "44px");
    const meter = modal.locator(".project-stake-meter");
    const totals = meter.locator(".project-stake-meter__total");
    await expect(totals.first()).toHaveCSS("background-color", "rgb(219, 199, 114)");
    await expect(totals.first()).toHaveCSS("border-right-color", "rgb(219, 199, 114)");
    await expect(totals.last()).toHaveCSS("border-left-color", "rgb(219, 199, 114)");
    const [required, divider, committed] = await meter.evaluate((element) => {
      return Array.from(element.children, (child) => {
        const { left, right, width } = child.getBoundingClientRect();
        return { left, right, width };
      });
    });
    expect(required!.width).toBeCloseTo(committed!.width, 1);
    expect(required!.width).toBeLessThanOrEqual(128);
    expect(required!.right).toBeCloseTo(divider!.left, 1);
    expect(divider!.right).toBeCloseTo(committed!.left, 1);
    await select.selectOption("Resources");
    await expect(select.locator('option[value="Resources"]')).toBeDisabled();
    await expect.poll(() => store.draft.stakeRows.length).toBe(1);
    await modal.getByRole("button", { name: /Add one stake dot/ }).click();
    const clear = modal.getByRole("button", { name: "Clear stake quantity" });
    await expect(clear).toBeEnabled();
    await expect(clear).toHaveCSS("height", "24px");
    await modal.getByRole("button", { name: /Add one stake dot/ }).focus();
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
    await expect(clear).toHaveCSS("outline-color", "rgb(219, 199, 114)");
    await expect(modal.locator(".project-stake-dot.is-filled")).toHaveCSS("opacity", "0.45");
    await clear.click();
    await expect(modal.locator(".project-stake-meter__committed-value")).toHaveText("0");
    await modal.getByRole("button", { name: "Remove stake row" }).click();
    await expect(select.locator('option[value="Resources"]')).toBeEnabled();
  });

  test.describe("Storyteller Admin Modal (desktop)", () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== "desktop-chromium", "Storyteller Admin is desktop-only");
    });

    test("Storyteller stake opens Admin Modal with autosave controls", async ({ page }) => {
      const draft = {
        ...emptyProjectDraft("Haven Watch", "aishe"),
        scope: 2,
        otherContributors: ["Contact", "Mentor"],
        stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 1 }],
      };
      await mockProjectApis(page, { draft, stage: "stake" });
      await page.goto("/projects?user=storyteller&token=st-token&char=aishe&focus=proj-1");
      const modal = page.locator('[data-note-surface="project-modal-admin"]');
      await expect(modal).toBeVisible();
      await expect(modal.getByRole("button", { name: "Open Data Editor" })).toBeVisible();
      await expect(modal.getByRole("button", { name: "Step Back" })).toBeVisible();
      await expect(modal.getByRole("button", { name: "Delete" })).toBeVisible();
      await expect(modal.getByText("Required:")).toBeVisible();
      await expect(modal.getByText("Committed:")).toBeVisible();
    });

    test("Storyteller Admin can edit goal and open the Data Editor", async ({ page }) => {
      const draft = {
        ...emptyProjectDraft("Haven Watch", "aishe"),
        scope: 2,
        goal: "Watch the haven",
        stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 1 }],
      };
      const store = await mockProjectApis(page, { draft, stage: "stake" });
      await page.goto("/projects?user=storyteller&token=st-token&char=aishe&focus=proj-1");
      const modal = page.locator('[data-note-surface="project-modal-admin"]');
      const goal = modal.getByLabel("Goal");
      await goal.click();
      await goal.fill("");
      // Type slowly across the autosave debounce: fields must stay enabled (no busy lock).
      await goal.pressSequentially("Keep the haven watched", { delay: 80 });
      await expect(goal).toBeEnabled();
      await expect(goal).toHaveValue("Keep the haven watched");
      await goal.blur();
      await expect.poll(() => store.draft.goal).toBe("Keep the haven watched");
      await modal.getByRole("button", { name: "Open Data Editor" }).click();
      const editor = page.locator('[data-note-surface="project-modal-admin-editor"]');
      await expect(editor).toBeVisible();
      await expect(editor.getByRole("button", { name: "Return" })).toBeEnabled();
      await editor.getByRole("button", { name: "Return" }).click();
      await expect(modal).toBeVisible();
    });

    test("Storyteller submitted modal offers Open Admin", async ({ page }) => {
      await mockProjectApis(page, {
        draft: emptyProjectDraft("Haven Watch", "aishe"),
        stage: "submitted",
      });
      await page.goto("/projects?user=storyteller&token=st-token&char=aishe&focus=proj-1");
      const modal = page.getByRole("dialog", { name: "Haven Watch" });
      await expect(modal.getByRole("button", { name: "Open Admin" })).toBeVisible();
      await modal.getByRole("button", { name: "Open Admin" }).click();
      await expect(page.locator('[data-note-surface="project-modal-admin"]')).toBeVisible();
    });

    test("Storyteller overview shows New NPC Project", async ({ page }) => {
      await mockProjectApis(page, {
        draft: emptyProjectDraft("Haven Watch", "aishe"),
        stage: "submitted",
      });
      await page.goto("/projects?user=storyteller&token=st-token");
      await expect(page.getByRole("button", { name: /NEW\s+NPC PROJECT/i })).toBeVisible();
      await page.getByRole("button", { name: /NEW\s+NPC PROJECT/i }).click();
      const admin = page.locator('[data-note-surface="project-modal-admin"]');
      await expect(admin).toBeVisible();
      await expect(admin.getByRole("combobox", { name: "NPC owner" })).toBeVisible();
    });

    test("NPC Admin Goal saves while the project is still in Stake", async ({ page }) => {
      const draft = {
        ...emptyProjectDraft("Spy Ring", null),
        goal: "Old goal",
        stakeRows: [{ source: "Prince", name: "Favor", focus: "", qty: 1 }],
      };
      const store = await mockProjectApis(page, { draft, stage: "stake" });
      await page.goto("/projects?user=storyteller&token=st-token&char=aishe&focus=proj-1");
      const modal = page.locator('[data-note-surface="project-modal-admin"]');
      await expect(modal).toBeVisible();
      const goal = modal.getByLabel("Goal");
      await goal.fill("Infiltrate the court");
      await goal.blur();
      await expect.poll(() => store.draft.goal).toBe("Infiltrate the court");
    });
  });

  test("volunteers stay optional while card-imposed stake is locked and separately editable", async ({ page }) => {
    const draft: ProjectDraft = {
      ...emptyProjectDraft("Haven Watch", "aishe"), scope: 1,
      pcContributors: ["aishe", "rashid"], requiredStakeMods: { aishe: 1, rashid: 1, lordLucien: 1 },
      stakeRows: [
        { source: "aishe", name: "Influence", focus: "", qty: 1 },
        { source: "rashid", name: "Allies", focus: "", qty: 3 },
        { source: "lordLucien", name: "Resources", focus: "", qty: 1 },
      ],
    };
    const store = await mockProjectApis(page, { draft, stage: "stake" });
    await page.goto("/projects?user=aishe&focus=proj-1");
    const modal = page.getByRole("dialog", { name: "Haven Watch" });
    const toggles = modal.getByRole("group", { name: "Late PC contributors" });
    await expect(toggles.getByRole("button")).toHaveCount(4);
    expect(await toggles.getByRole("button").evaluateAll((buttons) =>
      buttons.every((button) => button.scrollWidth <= button.clientWidth))).toBe(true);
    await expect(toggles.getByRole("button", { name: "Rashid" })).toBeDisabled();
    await expect(toggles.getByRole("button", { name: "Lord Lucien" })).toBeDisabled();
    const volunteer = toggles.getByRole("button", { name: "Fomorach" });
    await volunteer.click();
    await expect(volunteer).toHaveAttribute("aria-pressed", "true");
    const contributors = modal.locator(".project-stake-contributors__list");
    await expect(contributors.getByRole("listitem").last()).toHaveText("Fomorach:");
    await expect(contributors.getByRole("listitem").last().locator(".project-stake-contributors__empty")).toHaveCount(0);
    await expect(modal.getByRole("status")).toHaveText("Each Contributor must meet their required stake.");
    const extra = contributors.getByRole("listitem").filter({ hasText: "Aishe:" });
    await expect(extra.getByRole("group", { name: "1 more stake dot required" })).toBeVisible();
    await extra.getByRole("combobox", { name: "Add extra Advantage stake" }).selectOption("Resources");
    await extra.getByRole("button", { name: /Add one stake dot/ }).click();
    await expect(modal.getByRole("button", { name: "Launch", exact: true })).toBeEnabled();
    await expect.poll(() => store.draft.stakeRows.find((row) => row.extra)?.qty).toBe(1);
    await volunteer.click();
    await expect(volunteer).toHaveAttribute("aria-pressed", "false");
    await expect(contributors.getByText("Fomorach:")).toHaveCount(0);
  });

  test("a contributor edits their own stakes and sees the owner's summary", async ({ page }) => {
    const draft: ProjectDraft = {
      ...emptyProjectDraft("Haven Watch", "aishe"), scope: 2, pcContributors: ["aishe", "rashid"],
      stakeRows: [{ source: "aishe", name: "Contacts", focus: "", qty: 2 },
        { source: "rashid", name: "Allies", focus: "", qty: 1 }],
    };
    await mockProjectApis(page, { draft, stage: "stake" });
    await page.goto("/projects?user=rashid&focus=proj-1");
    const modal = page.getByRole("dialog", { name: "Haven Watch" });
    await expect(modal.locator(".project-stake-commit-row").filter({ hasText: "Allies" })).toBeVisible();
    await expect(modal.locator(".project-stake-commit-row").filter({ hasText: "Contacts" })).toBeVisible();
    await expect(modal.locator(".project-stake-contributors__list")).toHaveCount(0);
    await expect(modal.getByRole("group", { name: "2 of 2" })).toBeVisible();
  });

  test("Draft text fields and Ready goal get the requested styling", async ({ page }) => {
    const draft = { ...emptyProjectDraft("Haven Watch", "aishe"), goal: "Watch the haven" };
    const store = await mockProjectApis(page, { draft, stage: "draft" });
    await page.goto("/projects?user=aishe&focus=proj-1");
    const draftModal = page.locator('[data-note-surface="project-modal-draft"]');
    await expect(draftModal.locator(".project-modal__body")).toHaveCSS("row-gap", "4px");
    await expect(draftModal.locator(".project-modal__field--goal input")).toHaveCSS("color", "rgb(255, 228, 155)");
    await expect(draftModal.locator("textarea").first()).toHaveCSS("scrollbar-width", "thin");
    await draftModal.locator(".project-modal__field--goal input").fill("Keep watching the haven");
    const close = draftModal.getByRole("button", { name: "Close", exact: true });
    await expect(close).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(close).toHaveCSS("font-weight", "300");
    await close.click();
    await expect(draftModal).toHaveCount(0);
    expect(store.draft.goal).toBe("Keep watching the haven");
    store.stage = "ready";
    await page.goto("/projects?user=aishe&focus=proj-1");
    await expect(page.locator('[data-note-surface="project-modal-ready"] .project-ready-goal')).toHaveCSS("margin-bottom", "0px");
  });

  test("closing an unfinished deck and confirming a sealed deck take different return paths", async ({ page }) => {
    const store = await mockProjectApis(page, { stage: "complications" });
    const catalogCards = catalog.cards as CatalogCard[];
    const view = publicView(createGame({
      rollId: "pin-test", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe",
    }, catalogCards));
    const gameHref = "/g/pin-test?role=player&token=fixture&user=aishe&project=proj-1";
    let finishRequests = 0;
    await page.routeWebSocket(/\/parties\//, (socket) => {
      socket.send(JSON.stringify({ type: "state", role: "player", sessionId: "proj-1", view }));
      socket.onMessage((data) => {
        if (JSON.parse(String(data)).intent?.op !== "stop") return;
        finishRequests++;
        store.stage = "stake";
        socket.send(JSON.stringify({ type: "ended", sessionId: "proj-1", view: {
          ...view, ended: true, finalTotal: 2, totals: { ...view.totals, adjustedMargin: 1 },
          queue: [{ id: "fixture-effect", helper: "", styles: ["base"], listDisplay: "Short label", broadcastMsg: "Deferred effect" }],
        } }));
      });
    });
    await page.goto(gameHref);
    await page.getByRole("button", { name: "End Game" }).waitFor();
    await page.getByRole("button", { name: "Close and return to Project Dashboard" }).click();
    await expect(page).toHaveURL(/\/projects\?user=aishe$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.goto(gameHref);
    const endGame = page.getByRole("button", { name: "End Game" });
    await endGame.click();
    expect(finishRequests).toBe(0);
    const labels = await endGame.evaluate((button) => {
      const center = (selector: string) => {
        const range = document.createRange();
        range.selectNodeContents(button.querySelector(selector)!);
        const { x, y, width, height } = range.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      };
      return [center(".hold-btn__label"), center(".hold-btn__fill-text")];
    });
    expect(Math.abs(labels[0]!.x - labels[1]!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(labels[0]!.y - labels[1]!.y)).toBeLessThanOrEqual(1);
    await endGame.focus();
    await page.keyboard.down("Enter");
    const result = page.getByRole("dialog", { name: "Complications Results" });
    await expect(result.getByText("Deferred effect")).toBeVisible();
    await expect(result.getByText("Short label")).toHaveCount(0);
    await expect(result).toHaveCSS("background-image", /black-leather-texture\.webp/);
    await page.keyboard.up("Enter");
    await result.getByRole("button", { name: "View Board" }).click();
    await expect(result).toHaveCount(0);
    await page.getByRole("button", { name: "Continue" }).click();
    await result.getByRole("button", { name: "Confirm" }).click();
    await expect(page).toHaveURL(/\/projects\?user=aishe$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(finishRequests).toBe(1);
  });

  test("a failed deck returns directly to the hold-to-abandon modal", async ({ page }) => {
    await mockProjectApis(page, { stage: "complications-failed" });
    await page.goto("/projects?user=aishe&deckResult=proj-1");
    await expect(page.locator('[data-note-surface="project-modal-complications-failed"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Abandon", exact: true })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Launch Roll Results" })).toHaveCount(0);
  });

  test("the Storyteller's Close button saves edits before closing", async ({ page }) => {
    const store = await mockProjectApis(page, { stage: "submitted" });
    await page.goto("/projects?user=storyteller&token=st-token&char=aishe&focus=proj-1");
    const modal = page.locator('[data-note-surface="project-modal-submitted"]');
    await expect(modal).toBeVisible();
    await modal.getByLabel("Rewards", { exact: true }).fill("Additional Influence");
    await modal.getByRole("button", { name: "Close", exact: true }).click();
    await expect(modal).toHaveCount(0);
    expect(store.draft.rewards).toContain("Additional Influence");
  });

  test("the Storyteller can close a settled Launch roll", async ({ page }) => {
    const draft = {
      ...emptyProjectDraft("Haven Watch", "aishe"),
      launchOutcome: scoreLaunchRoll([{ value: 10, face: faceForValue(10) }], 1),
    };
    await mockProjectApis(page, { stage: "outcome", draft });
    await page.goto("/projects?user=storyteller&token=st-token&char=aishe&focus=proj-1");
    const roll = page.locator('[data-note-surface="project-modal-launch-roll"]');
    await expect(roll).toBeVisible();
    await expect(roll.locator(".launch-roll__body")).toHaveCSS("row-gap", "4px");
    await roll.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("a hold reveals once, inspection carries overlays, and a spotlit tap selects", async ({ page }) => {
    const cards = catalog.cards as CatalogCard[];
    const view = { ...publicView(createGame({
      rollId: "pin-hold", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe",
    }, cards)), queue: [{ id: "fixture-queue", listDisplay: "Queued fixture effect", styles: ["enhanced" as const], helper: "", isProjectEffect: false }] };
    const face = cards.find((card) => card.imageStem)!;
    const revealed = { ...view, slots: view.slots.map((slot, index) => index === 0 && slot ? {
      ...slot, name: face.name, imageStem: face.imageStem, up: true, negated: true, revalued: true, value: 3,
    } : slot) };
    const revealedId = revealed.slots[0]!.id;
    let pushView: (next: ReturnType<typeof publicView>) => void;
    const answers: string[] = [];
    let flipRequests = 0;
    await page.routeWebSocket(/\/parties\//, (socket) => {
      pushView = (next) => socket.send(JSON.stringify({ type: "state", role: "player", view: next }));
      pushView(view);
      socket.onMessage((data) => {
        const intent = JSON.parse(String(data)).intent;
        if (intent?.op === "flip") {
          flipRequests++;
          pushView(revealed);
        } else if (intent?.op === "answer") {
          answers.push(intent.text);
          pushView(revealed);
        }
      });
    });
    await page.goto("/g/pin-hold?role=player&token=fixture&user=aishe");
    const queue = page.getByRole("button", { name: "Queued effects" });
    await queue.click();
    await expect(queue).toHaveAttribute("aria-expanded", "true");
    const entry = page.locator(".queue-panel li");
    await expect(entry).toHaveCSS("line-height", await entry.evaluate((el) => getComputedStyle(el).fontSize));
    await queue.click();
    await expect(queue).toHaveAttribute("aria-expanded", "false");
    const addedEffects = Array.from({ length: 6 }, (_, index) => ({
      ...view.queue[0]!, id: `effect-${index}`, listDisplay: `Effect ${index + 1}`,
    }));
    pushView!({ ...view, queue: [...view.queue, ...addedEffects] });
    await expect(page.locator(".queue-panel__arrival").getByText("Effect 1")).toBeAttached();
    await expect(queue).toHaveAttribute("aria-expanded", "false");
    await queue.click();
    await expect(page.locator("#deck-queue-entries li")).toHaveCount(5);
    await page.getByRole("button", { name: "View all effects" }).click();
    const queueModal = page.getByRole("dialog", { name: "Effects Queue" });
    await expect(queueModal.getByText("Effect 1")).toBeVisible();
    await expect(queueModal.locator(".deck-results__effects")).toHaveCSS("scrollbar-width", "thin");
    await queueModal.getByRole("button", { name: "Close", exact: true }).click();
    await queue.click();
    const back = page.getByRole("button", { name: "Face-down complication in slot 1", exact: true });
    await back.waitFor();
    await expect(page.locator(".slot-grid")).not.toHaveClass(/is-dealing/);
    await back.focus();
    await page.keyboard.press("Enter");
    expect(flipRequests).toBe(0);
    await page.keyboard.down("Enter");
    const front = page.getByRole("button", { name: `${face.name} (negated)` });
    await front.waitFor();
    await page.keyboard.up("Enter");
    expect(flipRequests).toBe(1);
    await front.click();
    const inspection = page.getByRole("dialog", { name: `${face.name} (negated)` });
    await expect(inspection.locator(".card-overlay.negated")).toHaveCSS("opacity", "0.5");
    await expect(inspection.locator(".card-overlay.revalue")).toBeVisible();
    await inspection.getByRole("button", { name: "Close card inspection" }).click();
    await expect(inspection).toHaveCount(0);

    const selection = page.evaluate(() => window.CCLib.PromptSelectCard(1));
    await expect(page.getByRole("button", { name: "End Game" })).toBeDisabled();
    await expect(page.locator("#playmat-banner")).toBeVisible();
    await front.click();
    expect(await selection).toMatchObject({ slot: 1, id: revealedId });
    expect(await page.evaluate(() => window.CCLib.SelectRandomCard(1))).toMatchObject({ slot: 1, id: revealedId });
    await expect(page.getByRole("button", { name: "End Game" })).toBeEnabled();
    expect(flipRequests).toBe(1);

    pushView!({ ...revealed, spotlight: [revealedId], prompt: {
      cardId: revealedId, purpose: "board", input: "select", selectCount: 1,
      text: "Select a face-up card", options: [{ id: revealedId, label: face.name }], tokens: [],
    } });
    await expect(page.locator("#playmat-banner")).toBeVisible();
    await expect(page.locator(".leap-clone--prompt")).toBeVisible();
    await expect(page.locator(".card-spotlight-overlay")).toHaveCSS("opacity", "1");
    await expect(page.locator(".card-spotlight-brightness")).toBeVisible();
    await expect(page.getByRole("button", { name: `Expand ${face.name}` })).toBeVisible();
    await expect(page.locator(".leap-clone--prompt")).toHaveCSS("height", "32px");
    expect((await page.locator(".leap-clone--prompt").boundingBox())?.y).toBe(0);
    const banner = page.locator("#playmat-banner");
    await expect(banner).toHaveCSS("top", "32px");
    const bannerBox = (await banner.boundingBox())!;
    expect((await page.locator(".float-score-cluster").boundingBox())!.y).toBeGreaterThan(bannerBox.y + bannerBox.height);
    await front.click();
    await expect.poll(() => answers).toEqual([revealedId]);
    await expect(page.locator("#playmat-banner")).toBeHidden();
    await expect(page.locator(".leap-clone--prompt")).toHaveCount(0);

    pushView!({ ...revealed, tempSlots: [{ ...view.slots[1]!, id: "first-spill", slot: 11 }, null, null, null] });
    const sideSlot = page.getByRole("button", { name: "Face-down complication in slot 11" });
    await expect(sideSlot).toBeVisible();
    const gridPosition = (el: HTMLElement) => {
      const style = getComputedStyle(el);
      const alongRow = !matchMedia("(max-width: 700px) and (orientation: portrait)").matches;
      return { width: el.offsetWidth, height: el.offsetHeight, track: Number(alongRow ? style.gridColumnStart : style.gridRowStart) };
    };
    const side = await sideSlot.evaluate(gridPosition);
    const primary = await front.evaluate(gridPosition);
    expect(Math.abs(side.width - primary.width)).toBeLessThanOrEqual(1);
    expect(side.height).toBe(primary.height);
    expect(side.track).toBeLessThan(primary.track);
    expect(await front.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m43)).toBe(2);

    pushView!({ ...revealed, last: revealedId, ended: true, mode: "ended", finalTotal: 3 });
    await expect(page.getByRole("dialog", { name: "Complications Results" })).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Complications Results" })).toBeVisible();
  });

  test("a replacement deal waits for the outgoing card to finish discarding", async ({ page }) => {
    const g = createGame({
      rollId: "animated-discard", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe",
    }, catalog.cards);
    const outgoing = g.cards[g.slots[1]!]!;
    outgoing.up = true;
    let update: () => void;
    await page.routeWebSocket(/\/parties\//, (socket) => {
      const push = (steps?: ReturnType<typeof recordDeckMove>["steps"]) => socket.send(JSON.stringify({
        type: "state", role: "player", view: publicView(g), steps,
      }));
      push();
      update = () => push(recordDeckMove(g, () => discardCard(g, outgoing.id)).steps);
    });
    await page.goto("/g/animated-discard?role=player&token=fixture&user=aishe");
    await page.locator('[data-card-slot="1"].face-up').waitFor();
    await expect(page.locator(".slot-grid")).not.toHaveClass(/is-dealing/);
    await page.evaluate(() => {
      const animate = window.CCLib.AnimateDiscard;
      window.CCLib.AnimateDiscard = async (slot) => {
        document.body.dataset.discard = "started";
        await new Promise((resolve) => window.addEventListener("finish-fixture-discard", resolve, { once: true }));
        await animate(slot);
      };
    });
    update!();
    await expect(page.locator("body")).toHaveAttribute("data-discard", "started");
    await expect(page.locator('[data-card-slot="1"].face-up')).toBeVisible();
    await expect(page.locator('[data-card-slot="1"].face-down')).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event("finish-fixture-discard")));
    await expect(page.locator('[data-card-slot="1"].face-down')).toBeVisible();
  });

  test("a committed hold starts turning the back while the server supplies the face", async ({ page }) => {
    const view = publicView(createGame({
      rollId: "delayed-face", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe",
    }, catalog.cards));
    const face = catalog.cards.find((card) => card.name === "Powderkeg")!;
    let sendFace: () => void;
    let flipCount = 0;
    await page.routeWebSocket(/\/parties\//, (socket) => {
      const push = (next: typeof view) => socket.send(JSON.stringify({ type: "state", role: "player", view: next }));
      push(view);
      sendFace = () => push({ ...view, slots: [{ ...view.slots[0]!, up: true, name: face.name, imageStem: face.imageStem }, ...view.slots.slice(1)] });
      socket.onMessage((data) => { if (JSON.parse(String(data)).intent?.op === "flip") flipCount++; });
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/g/delayed-face?role=player&token=fixture&user=aishe");
    const slot = page.locator('[data-card-slot="1"]');
    await expect(slot).toBeVisible();
    await expect(page.locator(".slot-grid")).not.toHaveClass(/is-dealing/);
    await slot.focus();
    await page.keyboard.down("Enter");
    await expect.poll(() => flipCount).toBe(1);
    await expect.poll(() => slot.locator(".card-flipper").evaluate((el) => {
      return Math.abs(new DOMMatrix(getComputedStyle(el).transform).m33);
    })).toBeLessThan(0.9);
    await expect(slot.locator(".card-face[src]")).toHaveCount(0);
    sendFace!();
    await expect(slot).toHaveAccessibleName("Powderkeg");
    await page.keyboard.up("Enter");
    expect(flipCount).toBe(1);
  });

  test("a multi-card prompt marks the picks and clears its lighting before sending the answer", async ({ page }) => {
    const view = publicView(createGame({
      rollId: "pick-two", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe",
    }, catalog.cards));
    const definitions = ["A Matter of Pride", "Powderkeg"].map((name) => catalog.cards.find((card) => card.name === name)!);
    const choices = definitions.map(({ name, imageStem }, index) => ({ ...view.slots[index]!, up: true, name, imageStem }));
    view.slots = [...choices, ...view.slots.slice(2)];
    view.spotlight = choices.map(({ id }) => id);
    view.prompt = {
      cardId: choices[0]!.id, purpose: "board", text: "Choose two cards", input: "select", selectCount: 2, tokens: [],
      options: choices.map(({ id, name }) => ({ id, label: name })),
    };
    const answers: string[] = [];
    let lightsAtSend: Promise<{ banner: string; overlay: string }>;
    await page.routeWebSocket(/\/parties\//, (socket) => {
      socket.send(JSON.stringify({ type: "state", role: "player", view }));
      socket.onMessage((data) => {
        const intent = JSON.parse(String(data)).intent;
        if (intent?.op !== "answer") return;
        answers.push(intent.text);
        lightsAtSend = page.evaluate(() => ({
          banner: getComputedStyle(document.querySelector("#playmat-banner")!).visibility,
          overlay: getComputedStyle(document.querySelector(".card-spotlight-overlay")!).opacity,
        }));
      });
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/g/pick-two?role=player&token=fixture&user=aishe");
    const first = page.getByRole("button", { name: choices[0]!.name, exact: true });
    await expect(page.getByRole("button", { name: `Expand ${choices[0]!.name}` })).toBeVisible();
    await expect(page.locator(".leap-clone--prompt")).toHaveCSS("height", "32px");
    await expect(page.locator(".slot-grid")).not.toHaveClass(/is-dealing/);
    await first.click({ force: true });
    await expect(first).toHaveClass(/is-chosen/);
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#playmat-banner")).toHaveText("Select 1 more card.");
    expect(answers).toEqual([]);
    await page.getByRole("button", { name: choices[1]!.name, exact: true }).click({ force: true });
    await expect.poll(() => answers).toEqual([choices.map(({ id }) => id).join("\n")]);
    expect(await lightsAtSend!).toEqual({ banner: "hidden", overlay: "0" });
  });

  test("automated effects wait for the flip, flash both cards, and stagger their changes", async ({ page }) => {
    const view = publicView(createGame({
      rollId: "effect-motion", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe",
    }, catalog.cards));
    const powderkeg = catalog.cards.find((card) => card.name === "Powderkeg")!;
    const pride = catalog.cards.find((card) => card.name === "A Matter of Pride")!;
    const source = { ...view.slots[0]!, up: true, name: powderkeg.name, imageStem: powderkeg.imageStem };
    const base = { ...view.slots[1]!, up: true, name: pride.name, imageStem: pride.imageStem };
    const enhanced = { ...base, enhanced: true };
    const changed = { ...enhanced, revalued: true, value: 3 };
    view.slots[0] = source;
    let update: () => void;
    await page.routeWebSocket(/\/parties\//, (socket) => {
      const push = (next: typeof view, steps?: ReturnType<typeof recordDeckMove>["steps"]) => {
        socket.send(JSON.stringify({ type: "state", role: "player", view: next, steps }));
      };
      push(view);
      update = () => push({ ...view, slots: [source, changed, ...view.slots.slice(2)] }, [
        { kind: "reveal", card: base },
        { kind: "change", source: 1, card: enhanced },
        { kind: "change", source: 1, card: changed },
      ]);
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/g/effect-motion?role=player&token=fixture&user=aishe");
    const target = page.locator('[data-card-slot="2"]');
    await expect(target).toBeVisible();
    await expect(page.locator(".slot-grid")).not.toHaveClass(/is-dealing/);
    await page.evaluate(() => {
      const originalFlash = window.CCLib.FlashCard;
      const records: { slot: number | undefined; time: number; flipping: boolean; face: string | null | undefined }[] = [];
      window.CCLib.FlashCard = async (slot) => {
        const target = document.querySelector('[data-card-slot="2"]')!;
        records.push({ slot, time: performance.now(), flipping: target.classList.contains("is-flipping"),
          face: target.querySelector(".card-face")?.getAttribute("src") });
        document.body.dataset.fixtureFlashes = JSON.stringify(records);
        await originalFlash(slot);
      };
    });
    update!();
    await expect(target).toHaveClass(/is-flipping/);
    await expect(target.locator(".card-face")).toHaveAttribute("src", /a-matter-of-pride\.webp$/);
    await expect(target.locator(".card-overlay.revalue")).toBeVisible();
    const records = JSON.parse((await page.locator("body").getAttribute("data-fixture-flashes"))!);
    expect(records.map(({ slot, flipping }: { slot: number; flipping: boolean }) => [slot, flipping]))
      .toEqual([[1, false], [2, false], [1, false], [2, false]]);
    expect(records[0].face).toMatch(/a-matter-of-pride\.webp$/);
    expect(records[2].face).toMatch(/a-matter-of-pride_enhanced\.webp$/);
    expect(records[1].time - records[0].time).toBeLessThan(50);
    expect(records[2].time - records[0].time).toBeGreaterThanOrEqual(490);

    await page.evaluate(async () => {
      window.CCLib.SetBanner("First instruction", 1);
      await window.CCLib.ShowBanner(undefined, 1);
      window.CCLib.SetBanner("Second instruction", 2);
    });
    await expect(page.locator("#playmat-banner")).toHaveText("Second instruction");
    const withBanner = JSON.parse((await page.locator("body").getAttribute("data-fixture-flashes"))!);
    expect(withBanner.slice(4).map(({ slot }: { slot: number }) => slot)).toEqual([1, 2]);
  });

  test("a spotlight visibly brightens its card and darkens its neighbors", async ({ page }) => {
    const view = publicView(createGame({
      rollId: "lighting", rollType: "launch", color: "Pink", margin: -1, playerLabel: "Aishe",
    }, catalog.cards));
    await page.routeWebSocket(/\/parties\//, (socket) => {
      socket.send(JSON.stringify({ type: "state", role: "player", view }));
    });
    await page.goto("/g/lighting?role=player&token=fixture&user=aishe");
    const first = page.locator('[data-card-slot="1"]');
    const second = page.locator('[data-card-slot="2"]');
    await expect(first).toBeVisible();
    await expect(page.locator(".slot-grid")).not.toHaveClass(/is-dealing/);
    const boxes = [await first.boundingBox(), await second.boundingBox()];
    const sample = async () => {
      const png = await page.screenshot({ scale: "css" });
      return page.evaluate(async ({ png, boxes }) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const canvas = new OffscreenCanvas(image.width, image.height);
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        return boxes.map((box) => {
          if (!box) throw new Error("Expected a visible card to sample");
          const { data } = ctx.getImageData(box.x + box.width / 2 - 8, box.y + box.height / 2 - 8, 16, 16);
          let sum = 0;
          for (let i = 0; i < data.length; i += 4) sum += data[i]! + data[i + 1]! + data[i + 2]!;
          return sum / (16 * 16 * 3);
        });
      }, { png: png.toString("base64"), boxes });
    };
    const [selected, neighbor] = await sample();
    await page.evaluate(() => window.CCLib.SpotlightCards(1));
    const [brighter, darker] = await sample();
    expect(brighter!).toBeGreaterThan(selected! * 1.08);
    expect(darker!).toBeLessThan(neighbor! * 0.75);
  });

  test("player draft does not flash the map token; ready project does", async ({ page }) => {
    await mockProjectApis(page, {
      draft: emptyProjectDraft("Haven Watch", "aishe"),
      stage: "draft",
    });

    await page.goto("/?session=tts-tr&user=aishe");
    const token = page.getByRole("button", { name: "Project Dashboard" });
    await expect(token).toBeVisible();
    await expect(token).not.toHaveClass(/awaiting-action/);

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
    // Submitted is Storyteller's turn — player map token stays quiet.
    await expect(page.getByRole("button", { name: "Project Dashboard" })).not.toHaveClass(/awaiting-action/);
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
    await expect(page.getByLabel("Skill")).toContainText("Awareness (3)");
    await expect(page.getByLabel("Skill")).toContainText("Politics (2)");

    await page.getByLabel("Unit").selectOption("weeks");
    await page.locator(".project-modal__date-native").fill("2026-11-30", { force: true });
    await page.getByLabel("Scope").fill("3");
    await page.getByLabel("Skill").selectOption("awareness");
    await page.getByLabel("Advantage").selectOption("Resources");
    await page.getByLabel("Rewards", { exact: true }).fill("Major Influence in the Ward");
    await expect(page.getByRole("button", { name: "Approve" })).toBeEnabled();
    await page.getByRole("button", { name: "Approve" }).click();

    await expect(page.getByRole("heading", { name: "Submitted Projects" })).toBeVisible();
    await expect(page.locator("button.project-card.card-type-roll")).toBeVisible();
    await expect(page.locator('[data-note-surface="project-modal-launch-roll"]')).toHaveCount(0);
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
    const roll = page.locator('[data-note-surface="project-modal-launch-roll"]');
    await expect(roll).toBeVisible();
    await roll.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Withdraw" }).click();
    await expect(page.getByRole("heading", { name: "Draft Projects" })).toBeVisible();
  });

  test("non-owner project modals show the Project Owner subheader", async ({ page }) => {
    await mockProjectApis(page, {
      draft: emptyProjectDraft("Haven Watch", "aishe"),
      stage: "submitted",
    });
    await page.goto("/projects?user=storyteller&token=st-token&char=aishe&focus=proj-1");
    const modal = page.getByRole("dialog", { name: "Haven Watch" });
    await expect(modal.getByText("(Project Owner: Aishe Tache)")).toBeVisible();

    await page.goto("/projects?user=aishe&focus=proj-1");
    const ownerModal = page.getByRole("dialog", { name: "Haven Watch" });
    await expect(ownerModal).toBeVisible();
    await expect(ownerModal.getByText(/Project Owner:/)).toHaveCount(0);
  });

  test("storyteller character board shows that player's draft projects", async ({ page }) => {
    await mockProjectApis(page, {
      draft: emptyProjectDraft("Secret Draft", "aishe"),
      stage: "draft",
    });
    await page.goto("/projects?user=storyteller&token=st-token&char=aishe");
    await expect(page.getByRole("heading", { name: "Draft Projects" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Secret Draft" })).toBeVisible();
    await expect(page.locator("button.project-card.card-type-new")).toHaveCount(0);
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
