import { queueFace, tableEffect, type QueueChoice, type QueuedProjectChange } from "./queueRules";
import { CHARACTER_KEYS, CHARACTER_LABEL, isCharacterKey, type ProjectStakeMods } from "../../../worker/sessions";
import { EMPTY_SHEET, statusDecision } from "./sheet";
import { resolveBroadcastSession } from "./broadcastText";
import type { CardInstance, DeckPrompt, GameState, QueuedEffect } from "./types";
import type { Rng } from "./game";

type Option = { id: string; label: string; vars?: Record<string, string> };

const COTERIE_ORDER = ["lordLucien", "rashid", "aishe", "fomorach", "blackCaesar"] as const;

const questions: Record<QueueChoice, string> = {
  condition: "Choose a Beast or Debilitation effect to clear.",
  randomProject: "Choose an active PC Project.",
  project: "Choose an active PC Project.",
  npc: "Name an NPC with conflicting interests.",
  status: "Choose which highest-rated Status to reduce.",
  pc: "Choose a coterie-mate.",
  twoPcs: "Choose two coterie-mates.",
  stakeTwo: "Who will stake the two required dots? Pick one coterie-mate per row (same person may take both).",
  conviction: "Choose one of your Convictions to replace.",
  tenet: "Choose one Chronicle Tenet to replace.",
  knownProject: "Choose a known NPC Project to Hijack or Loot.",
  power: "Choose a Discipline Power you cannot use.",
  discipline: "Choose a Discipline you cannot use.",
  domainBenefit: "Choose a Domain Control benefit to reduce.",
};

const choiceGuidance: Readonly<Partial<Record<string, string | readonly [string, string]>>> = {
  Absolution: "The chosen Beast or Debilitation effect will be cleared once this game ends.",
  Breakthrough: ["The chosen Project’s time Increment will drop one step.", "The chosen Project’s Die will be halved, rounded down."],
  Cathexis: "You must confront this NPC before this Project resolves, or the Project fails.",
  "Crisis Management": ["Halve that Project’s Die, rounded down, then Rush it.", "The Storyteller will prepare a Rush attempt for you against the chosen Project."],
  "Guilt By Association": ["Choose among the highest tied Status Advantages. The chosen Status drops by one dot until the end of the Session after next.", "Choose among the highest tied Status Advantages. The chosen Status drops by two dots until the end of the Session after next."],
  "Heavy Lies the Crown": "Whoever you choose must also spend Willpower whenever you spend it to reroll, until the end of the next Session.",
  "Immortal Clay": ["Discard the chosen Conviction and design its replacement.", "Work with the Storyteller to replace the chosen Chronicle Tenet."],
  "In A Bind": ["The chosen coterie-mate must stake one Advantage dot on <PROJECT.title> or the Project fails.", "Choose who covers each required Advantage dot. The same coterie-mate may take both. <PROJECT.title> fails if they cannot cover both dots."],
  "Irresistible Opportunity": ["You receive +4 on the rolls for your attempt to Hijack or Loot that Project.", "The Storyteller will prepare your attempt to Hijack or Loot the chosen Project."],
  "Mental Block": ["You cannot use the chosen Power until the end of the Session after next.", "You cannot use any Powers from the chosen Discipline until the end of the Session after next."],
  "Prolonged Absence": "The chosen benefit drops one tier until the end of the Session after next. A Minor benefit is suspended entirely.",
  "Under the Bus": ["Their player draws and resolves a Complication with Value zero.", "Their player draws, enhances, and resolves a Complication with Value zero."],
};

function playerKey(g: GameState) {
  const owner = g.projects.find((project) => project.current)?.ownerKey;
  const label = g.target.playerLabel.toLowerCase();
  return owner ?? CHARACTER_KEYS.find((key) => {
    const name = CHARACTER_LABEL[key].toLowerCase();
    return label === name || label.startsWith(`${name} `);
  });
}

function options(g: GameState, choice: QueueChoice): Option[] {
  const sheet = g.sheet ?? EMPTY_SHEET;
  const names = (values: string[], token: string) => [...new Set(values)].map((name) => ({
    id: name, label: name, vars: { [token]: name },
  }));
  switch (choice) {
    case "condition":
      return (sheet.conditions ?? []).map(({ id, title }) => ({ id, label: title, vars: { "CHOSEN_CONDITION.name": title } }));
    case "domainBenefit": {
      const consequences = { minor: "suppressed", major: "reduced from Major to Minor", full: "reduced from Full to Major" };
      return (sheet.domainBenefits ?? []).map(({ id, label, tier }) => ({
        id, label: tier ? `${label} (${tier[0]?.toUpperCase()}${tier.slice(1)})` : label, vars: {
          "CHOSEN_BENEFIT.districtName": label,
          "CHOSEN_BENEFIT.consequence": tier ? consequences[tier] : "reduced by one tier",
          DISTRICT: label,
          ORIGINAL_TIER: tier ? `${tier[0]?.toUpperCase()}${tier.slice(1)}` : "",
        },
      }));
    }
    case "randomProject":
    case "project": {
      const active = g.projects.filter((project) => !project.current);
      const pool = choice === "randomProject" && !active.length ? g.projects : active;
      return pool.map((project) => ({
        id: project.id,
        label: project.owner ? `${project.title} (${project.owner})` : project.title,
        vars: {
          "CHOSEN_PROJECT.owner.fullName": project.owner ?? "",
          "CHOSEN_PROJECT.title": project.title,
        },
      }));
    }
    case "status": {
      const best = statusDecision(sheet.status);
      if (best.kind === "none") return [];
      return names(best.kind === "tied" ? best.rows.map((row) => row.focus) : [best.focus], "CHOSEN_ADVANTAGE.focus");
    }
    case "pc":
    case "twoPcs": {
      const player = playerKey(g);
      return COTERIE_ORDER.filter((key) => key !== player).map((id) => ({
        id, label: CHARACTER_LABEL[id], vars: { "CHOSEN_PC.fullName": CHARACTER_LABEL[id], "CHOSEN_PC.key": id },
      }));
    }
    case "stakeTwo":
      // Same four coterie-mates as `pc`; the prompt shows them twice (one row per required dot).
      return options(g, "pc");
    case "conviction":
      return names(sheet.convictions, "CHOSEN_CONVICTION.name");
    case "tenet":
      return names(sheet.tenets, "CHOSEN_TENET.title");
    case "power":
      return names(sheet.disciplines.flatMap(({ powers }) => powers), "CHOSEN_POWER.name");
    case "discipline":
      return names(sheet.disciplines.map(({ name }) => name), "CHOSEN_DISCIPLINE.name");
    default:
      return [];
  }
}

export function prepareQueuedResolution(
  g: GameState,
  card: CardInstance,
  saved: string[] | undefined,
  rng: Rng,
): { entry?: QueuedEffect; prompt?: DeckPrompt; answers?: string[] } {
  const version = card.enhanced ? "enhanced" : "base";
  const face = queueFace(card.name, version);
  if (!face) return {};
  const project = g.projects.find((row) => row.current);
  const vars: Record<string, string> = {
    PC: g.target.playerLabel,
    "PC.fullName": g.target.playerLabel,
    "PROJECT.title": project?.title || "this Project",
  };
  const sessionNum = g.sheet?.sessionNum;
  const render = (text: string) => resolveBroadcastSession(
    text.replace(/<([^>]+)>/g, (_, key: string) => vars[key] ?? ""), sessionNum,
  );
  const choice = face.choice === "stakeTwo" && !project ? undefined : face.choice;
  let answers = saved;
  let prompt: DeckPrompt | undefined;
  let pendingManualChoice = false;
  if (choice) {
    const pool = options(g, choice);
    const count = choice === "twoPcs" || choice === "stakeTwo" ? 2 : 1;
    const text = choice === "npc";
    if (!text && pool.length < count && choice !== "stakeTwo") {
      if (choice === "project" || choice === "randomProject" || choice === "status" ||
          (choice === "domainBenefit" && g.sheet?.domainBenefits !== undefined) ||
          (choice === "condition" && sheetHasConditions(g))) return {};
      if (choice !== "condition" && choice !== "knownProject" && choice !== "domainBenefit") return {};
      pendingManualChoice = true;
    }
    if (choice === "stakeTwo" && pool.length < 1) {
      pendingManualChoice = true;
    }
    // Normalize legacy combo ids ("rashid+aishe") and single-id enhanced answers into two picks.
    if (answers && choice === "stakeTwo") {
      answers = normalizeStakeTwoAnswers(answers, pool);
    }
    if (!answers && !pendingManualChoice) {
      const automatic = choice === "randomProject" ? pool[Math.floor(rng() * pool.length)] : pool.length === 1 ? pool[0] : undefined;
      if (automatic) answers = choice === "stakeTwo" ? [automatic.id, automatic.id] : [automatic.id];
    }
    if (answers) {
      answers.forEach((answer, i) => {
        const chosen = pool.find((option) => option.id === answer || option.label === answer);
        Object.assign(vars, chosen?.vars);
        if ((choice === "twoPcs" || choice === "stakeTwo") && chosen) {
          vars[`CHOSEN_PCS[${i}].fullName`] = chosen.label;
          vars[`CHOSEN_PCS[${i}].key`] = chosen.id;
        }
      });
      if (text) vars["CHOSEN_NPC.fullName"] = answers[0] ?? "";
      if (vars["CHOSEN_ADVANTAGE.focus"]) vars.STATUSFOCUS = vars["CHOSEN_ADVANTAGE.focus"];
      if (vars["CHOSEN_PC.fullName"]) vars["COTERIE_MATE NAME"] = vars["CHOSEN_PC.fullName"];
      if (vars["CHOSEN_PCS[0].fullName"]) {
        vars["COTERIE_MATE_1 NAME"] = vars["CHOSEN_PCS[0].fullName"];
        vars["COTERIE_MATE_2 NAME"] = vars["CHOSEN_PCS[1].fullName"] ?? "";
      }
      if (vars["CHOSEN_POWER.name"]) vars.POWER = vars["CHOSEN_POWER.name"];
      if (vars["CHOSEN_DISCIPLINE.name"]) vars.DISCIPLINE = vars["CHOSEN_DISCIPLINE.name"];
    } else if (!pendingManualChoice) {
      const guidance = choiceGuidance[card.name];
      const detail = typeof guidance === "string" ? guidance : guidance?.[version === "enhanced" ? 1 : 0];
      prompt = {
        cardId: card.publicId,
        text: questions[choice],
        ...(detail && { subtext: render(detail) }),
        options: pool.map(({ id, label }) => ({ id, label })),
        selectCount: count,
        input: text ? "text" : "select",
        purpose: "fill",
        tokens: [],
        ...(choice === "stakeTwo" ? {
          rowLabels: ["First staked dot", "Second staked dot"],
          allowDuplicateSelections: true,
        } : {}),
      };
    }
  }

  const projectEffect = face.project;
  const projectId = projectEffect?.target === "chosen" ? answers?.[0] : project?.id;
  let projectChange: QueuedProjectChange | undefined;
  if (projectEffect && projectId && !prompt && !pendingManualChoice) {
    if (projectEffect.op === "addStake") {
      const recipients = stakeRecipients(g, choice, answers, projectEffect.participant);
      const keys = recipients.filter((key) => typeof key === "string" && isCharacterKey(key));
      const additions: ProjectStakeMods = {};
      if (keys.length && keys.length === recipients.length) {
        const each = projectEffect.amount / keys.length;
        for (const key of keys) additions[key] = (additions[key] ?? 0) + each;
        projectChange = { id: projectId, op: "addStake", additions };
      }
    } else {
      projectChange = { id: projectId, op: projectEffect.op, amount: projectEffect.amount, followUp: projectEffect.followUp };
    }
  }
  const notice = projectChange?.op === "addStake" ? undefined : pendingManualChoice
    ? (choice === "knownProject" && face.notice
      ? render(face.notice.replace("<CHOSEN_PROJECT.title>", "a known NPC Project"))
      : questions[choice!])
    : face.notice && render(face.notice);
  const waitingOnChoice = Boolean(prompt || pendingManualChoice);
  const guidance = choiceGuidance[card.name];
  const guidanceDetail = typeof guidance === "string"
    ? guidance
    : guidance?.[version === "enhanced" ? 1 : 0];
  // While a choice is open, still show effect wording (not only the card name) so Results
  // / queue previews describe what will happen — especially Irresistible Opportunity.
  const pendingDescription = waitingOnChoice
    ? render(
      (guidanceDetail || face.display || card.name)
        .replace(/<CHOSEN_PROJECT\.title>/g, "a known NPC Project"),
    )
    : "";
  const entry: QueuedEffect = {
    id: card.publicId,
    isProjectEffect: Boolean(projectEffect),
    styles: card.category === "Benefit" ? [version, "benefit"] : [version],
    listDisplay: waitingOnChoice ? (pendingDescription || card.name) : render(face.display),
    broadcastMsg: waitingOnChoice
      ? (face.broadcast
        ? render(face.broadcast.replace(/<CHOSEN_PROJECT\.title>/g, "a known NPC Project"))
        : pendingDescription)
      : (face.broadcast ? render(face.broadcast) : ""),
    ...(waitingOnChoice ? { helper: "queueNote" } : tableEffect(face, card.name, version, render, answers, sessionNum)),
    ...(!prompt && (notice || projectChange) ? {
      postGame: {
        notice: notice || undefined,
        project: projectChange,
      },
    } : {}),
  };
  return { entry, prompt, answers };
}

function sheetHasConditions(g: GameState) {
  return g.sheet?.conditions !== undefined;
}

/** Expand legacy combo ids and pad a single pick into two stake-dot answers. */
function normalizeStakeTwoAnswers(answers: string[], pool: readonly Option[]): string[] {
  const flat = answers.flatMap((answer) => answer.split("+").map((part) => part.trim()).filter(Boolean));
  const valid = flat.filter((id) => pool.some((option) => option.id === id || option.label === id));
  if (valid.length >= 2) return valid.slice(0, 2);
  if (valid.length === 1) return [valid[0]!, valid[0]!];
  return [];
}

function stakeRecipients(
  g: GameState,
  choice: QueueChoice | undefined,
  answers: string[] | undefined,
  participant: "owner" | "chosen" | undefined,
): string[] {
  if (participant === "owner") {
    const key = playerKey(g);
    return key ? [key] : [];
  }
  if (choice === "stakeTwo" && answers?.length) {
    return normalizeStakeTwoAnswers(answers, options(g, "pc"));
  }
  const selected = choice && options(g, choice).find(({ id, label }) => id === answers?.[0] || label === answers?.[0]);
  return selected?.id.split("+") ?? [];
}

/** Base face keeps only the first enhanced stake-dot pick when unenhancing In A Bind. */
export function baseAnswersFromEnhancedStakeTwo(enhanced: readonly string[] | undefined): string[] | undefined {
  if (!enhanced?.length) return undefined;
  const first = enhanced[0]!.split("+")[0]?.trim();
  return first ? [first] : undefined;
}
