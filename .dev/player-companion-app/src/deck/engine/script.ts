import { statusDecision, type DeckSheet } from "./sheet";
import type { PromptOption, ProjectSnap } from "./types";

/** The five player characters. A coterie-mate prompt is this list without the one who is playing. */
export const COTERIE = ["Lord Lucien", "Rashid", "Aishe", "Fomórach", "Black Caesar"];

const CONTROL =
  /^(PLAYER PROMPT|STORYTELLER PROMPT|BUTTON-ROW|DROPDOWN|INPUT FIELD|NPC INPUT FIELD|THEN|ST NOTE)\b/i;

export interface ScriptContext {
  pc: string;
  projects: ProjectSnap[];
  sheet: DeckSheet;
  vars: Record<string, string>;
}

export interface ParsedPrompt {
  who: "player" | "storyteller";
  text: string;
  tokens: string[];
  input: "text" | "select";
  selectCount: number;
  options: PromptOption[];
  source: string;
  error?: string;
}

export interface PreparedScript {
  skip: boolean;
  display: string;
  instruction: string;
  prompt: ParsedPrompt | null;
}

interface Branch {
  condition: string | null;
  body: string;
}

export function otherPcs(pc: string): string[] {
  const key = pc.trim().toLowerCase();
  return COTERIE.filter((name) => name.toLowerCase() !== key);
}

export function prepareScript(text: string, ctx: ScriptContext): PreparedScript {
  const branch = pickBranch(splitBranches(text), ctx);
  if (!branch) return { skip: true, display: "", instruction: "", prompt: null };
  const clause = splitClause(branch.body);
  if (clause === "nothing" || !clause) return { skip: true, display: "", instruction: "", prompt: null };
  const prompt = parsePrompt(clause.instruction, ctx);
  return {
    skip: false,
    display: fill(clause.display, ctx),
    instruction: clause.instruction,
    prompt,
  };
}

export function fill(text: string, ctx: ScriptContext): string {
  const vars: Record<string, string> = { PC: ctx.pc, ...ctx.vars };
  return text.replace(/<([^>]+)>/g, (full, raw: string) => {
    const name = raw.trim();
    if (CONTROL.test(name)) return full;
    return vars[name] ?? full;
  });
}

/** Names a prompt collects, then any still-empty tokens in the lines, in order. */
export function bindAnswers(tokens: string[], answers: string[], texts: string[]): Record<string, string> {
  const vars: Record<string, string> = {};
  const named = tokens.filter(Boolean);
  if (named.length > 0) {
    named.forEach((token, index) => {
      if (answers[index]) vars[token] = answers[index];
    });
    return vars;
  }
  const open = texts.flatMap(tokensIn).filter((name) => name !== "PC" && name !== "SESSION NUM");
  const unique = [...new Set(open)];
  unique.forEach((token, index) => {
    if (answers[index]) vars[token] = answers[index];
  });
  return vars;
}

function tokensIn(text: string): string[] {
  return [...text.matchAll(/<([^>]+)>/g)]
    .map((match) => (match[1] || "").trim())
    .filter((name) => !CONTROL.test(name));
}

function splitBranches(text: string): Branch[] {
  if (!/\*\*(?:IF|ELSE)/.test(text)) return [{ condition: null, body: text }];
  const parts = text.split(/\*\*(IF[\s\S]*?|ELSE)\*\*/);
  const branches: Branch[] = [];
  if (parts[0]?.trim()) branches.push({ condition: null, body: parts[0] });
  for (let i = 1; i < parts.length; i += 2) {
    const head = parts[i] || "";
    const condition = head === "ELSE" ? "ELSE" : head.replace(/^IF\s*/, "").trim();
    branches.push({ condition, body: parts[i + 1] || "" });
  }
  return branches;
}

function pickBranch(branches: Branch[], ctx: ScriptContext): Branch | null {
  const unknown: Branch[] = [];
  for (const branch of branches) {
    if (branch.condition === "ELSE") continue;
    const matched = branch.condition == null ? true : matches(branch.condition, ctx);
    if (matched === true) return branch;
    if (matched == null) unknown.push(branch);
  }
  const fallback = branches.find((branch) => branch.condition === "ELSE");
  if (fallback && unknown.length === 0) return fallback;
  const plain = unknown.find((branch) => !/<(?:PLAYER|STORYTELLER) PROMPT/.test(branch.body));
  return plain || unknown[0] || fallback || null;
}

function matches(condition: string, ctx: ScriptContext): boolean | null {
  const text = condition.toLowerCase();
  if (text.includes("no active pc project")) return ctx.projects.length === 0;
  if (text.includes("status advantage")) {
    const decided = statusDecision(ctx.sheet.status);
    if (text.includes("no status")) return decided.kind === "none";
    if (text.includes("strictly highest")) return decided.kind === "highest";
    if (text.includes("tied")) return decided.kind === "tied";
  }
  return null;
}

function splitClause(body: string): { display: string; instruction: string } | "nothing" | null {
  if (/\((?:Queue|Broadcast) nothing\.\)/i.test(body) && !body.includes("|")) return "nothing";
  const at = body.lastIndexOf('" |');
  if (at < 0) {
    const quoted = body.match(/^\s*"([\s\S]*)"\s*\.?\s*$/);
    if (quoted?.[1] != null) return { display: quoted[1], instruction: "" };
    return /\bnothing\b/i.test(body) ? "nothing" : null;
  }
  const start = body.indexOf('"');
  if (start < 0 || start > at) return null;
  return { display: body.slice(start + 1, at), instruction: body.slice(at + 3).trim() };
}

function parsePrompt(instruction: string, ctx: ScriptContext): ParsedPrompt | null {
  const tag = instruction.match(/<(PLAYER|STORYTELLER) PROMPT(?::([^>]*))?>/i);
  if (!tag) return null;
  const who = (tag[1] || "").toUpperCase() === "PLAYER" ? "player" : "storyteller";
  const tokens = (tag[2] || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const control = readControl(instruction);
  const quoted = instruction.match(/"([^"]*)"/);
  const question = (who === "storyteller"
    ? (quoted?.[1] || "").replace(/<PC(?:\.fullName)?>/gi, ctx.pc)
    : fill(quoted?.[1] || "", ctx))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const selectInControl = control?.source.match(/select\s+(\d+)/i);
  const selectCount = selectInControl ? Number(selectInControl[1]) : Math.max(1, tokens.length > 1 ? tokens.length : 1);
  const source = (control?.source || "").replace(/,?\s*select\s+\d+/i, "").trim();
  const input = !control || /INPUT FIELD/i.test(control.kind) ? "text" : "select";
  if (who === "storyteller" || input === "text") {
    return { who, text: question, tokens, input: "text", selectCount, options: [], source };
  }
  const options = optionsFor(source, ctx);
  return {
    who,
    text: question,
    tokens,
    input: "select",
    selectCount,
    options: options || [],
    source,
    error: options == null
      ? "That list is not on this phone."
      : options.length === 0
        ? "There is nothing to choose."
        : undefined,
  };
}

/** A control tag may contain another `<PC>` token, so the closing `>` is not the first one. */
function readControl(instruction: string): { kind: string; source: string } | null {
  const open = instruction.match(/<(BUTTON-ROW|DROPDOWN|INPUT FIELD|NPC INPUT FIELD)\b/i);
  if (!open || open.index == null || !open[1]) return null;
  let depth = 1;
  let source = "";
  for (let i = open.index + open[0].length; i < instruction.length; i++) {
    const ch = instruction[i] || "";
    if (ch === "<") {
      depth += 1;
      source += ch;
    } else if (ch === ">") {
      depth -= 1;
      if (depth === 0) break;
      source += ch;
    } else {
      source += ch;
    }
  }
  return { kind: open[1], source: source.replace(/^:/, "").trim() };
}

function named(rows: readonly string[]): PromptOption[] {
  return rows.filter(Boolean).map((name) => ({ id: name, label: name }));
}

function optionsFor(source: string, ctx: ScriptContext): PromptOption[] | null {
  const text = source.toLowerCase();
  if (text.includes("other pc")) return otherPcs(ctx.pc).map((name) => ({ id: name, label: name }));
  if (text.includes("project")) {
    return ctx.projects.map((project) => ({ id: project.id, label: project.title || project.id }));
  }
  if (text.includes("status")) {
    const decided = statusDecision(ctx.sheet.status);
    const rows = text.includes("tied") && decided.kind === "tied" ? decided.rows : ctx.sheet.status;
    return rows.map((row) => ({ id: row.focus, label: row.focus }));
  }
  if (text.includes("conviction")) return named(ctx.sheet.convictions);
  if (text.includes("tenet")) return named(ctx.sheet.tenets);
  if (text.includes("discipline power") || text.includes("powers")) {
    return named(ctx.sheet.disciplines.flatMap((row) => row.powers));
  }
  if (text.includes("discipline")) return named(ctx.sheet.disciplines.map((row) => row.name));
  return null;
}
