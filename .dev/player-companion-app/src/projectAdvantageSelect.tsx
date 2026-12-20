/**
 * Shared Project Launch / Stake Advantage dropdown options.
 * Displayed free = chronicle sheet free minus Companion library stakes.
 */

import type { ChronicleAdvantage, ChroniclePcSlice } from "./chronicleSnapshot";
import { advantageOptionValue, formatSkillLabel } from "./launchRoll";
import { V5_SKILLS, type LibrarySession } from "./sessions";
import {
  effectiveAdvantageFree,
  sumCommittedAdvantageDots,
} from "../worker/sessions";

type AdvantageCategory = "background" | "merit";

export function advantageCategoryOf(entry: ChronicleAdvantage): AdvantageCategory | null {
  const raw = entry.category;
  if (!raw || typeof raw !== "string") return null;
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  if (lower === "merits" || lower.includes("merit")) return "merit";
  if (lower === "backgrounds" || lower.includes("background")) return "background";
  return "background";
}

export function skillSpecialtiesFor(
  pc:
    | {
        specialties?:
          | readonly { skill: string; name: string }[]
          | Readonly<Record<string, readonly string[] | string>>;
      }
    | null
    | undefined,
  skill: string,
): string[] {
  const raw = pc?.specialties;
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter((row) => typeof row === "object" && row && (row as { skill?: string }).skill === skill)
      .map((row) => String((row as { name: string }).name).trim())
      .filter(Boolean);
  }
  const bySkill = (raw as Record<string, readonly string[] | string>)[skill];
  if (Array.isArray(bySkill)) return bySkill.map(String).map((part) => part.trim()).filter(Boolean);
  if (typeof bySkill === "string" && bySkill.trim()) return [bySkill.trim()];
  return [];
}

export function skillOptionStyle(value: number): {
  color: string;
  fontStyle?: "italic";
  textTransform?: "uppercase";
} {
  if (value >= 4) return { color: "#FFFFFF", textTransform: "uppercase" };
  if (value === 3) return { color: "#FFFFFF" };
  if (value >= 1) return { color: "#AAAAAA" };
  return { color: "#777777", fontStyle: "italic" };
}

function advantageOptionClass(
  source: "pc" | "coterie",
  category: AdvantageCategory | null,
): string {
  if (!category) return source === "coterie" ? "project-advantage-option--coterie" : "";
  if (source === "coterie") {
    return category === "merit"
      ? "project-advantage-option--coterie-merit"
      : "project-advantage-option--coterie-bg";
  }
  return category === "merit"
    ? "project-advantage-option--pc-merit"
    : "project-advantage-option--pc-bg";
}

function sortAdvantagesForSelect(
  entries: readonly ChronicleAdvantage[],
): ChronicleAdvantage[] {
  const rank = (entry: ChronicleAdvantage) => {
    const cat = advantageCategoryOf(entry);
    if (cat === "merit") return 1;
    if (cat === "background") return 0;
    return 0;
  };
  return [...entries].sort((a, b) => {
    const byCat = rank(a) - rank(b);
    if (byCat !== 0) return byCat;
    return (a.label || a.name).localeCompare(b.label || b.name);
  });
}

/** Apply Companion library stake reservations to chronicle sheet free. */
export function mapAdvantagesWithLibraryFree<T extends ChronicleAdvantage>(
  entries: readonly T[],
  opts: {
    readonly librarySessions: readonly LibrarySession[];
    readonly stakerKey: string;
    readonly coterie: boolean;
    readonly excludeSessionId?: string;
    readonly presentDay?: { year: number; month: number; day: number } | null;
  },
): T[] {
  return entries.map((entry) => ({
    ...entry,
    free: effectiveAdvantageFree(
      entry.free,
      sumCommittedAdvantageDots(opts.librarySessions, {
        name: entry.name,
        focus: (entry.focus || "").trim(),
        coterie: opts.coterie,
        stakerKey: opts.stakerKey,
        excludeSessionId: opts.excludeSessionId,
        presentDay: opts.presentDay,
      }),
    ),
  }));
}

export function ratedSkillOptions(pcSlice: ChroniclePcSlice | null | undefined): {
  skill: string;
  value: number;
  label: string;
  specialties: string[];
}[] {
  const pcSkills = pcSlice?.skills;
  return [...V5_SKILLS]
    .map((skill) => {
      const value = pcSkills?.[skill] ?? 0;
      const specialties = skillSpecialtiesFor(pcSlice, skill);
      return { skill, value, label: formatSkillLabel(skill), specialties };
    })
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

/** True when the Advantage select shows a real option (not a stale / unmatched draft string). */
export function launchAdvantageSelected(
  value: string,
  pcAdvantages: readonly ChronicleAdvantage[],
  coterieAdvantages: readonly ChronicleAdvantage[],
): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (pcAdvantages.length === 0 && coterieAdvantages.length === 0) {
    // No chronicle list yet — string non-empty is enough (approveComplete still gates).
    return true;
  }
  for (const entry of pcAdvantages) {
    if (advantageOptionValue(entry, false) === trimmed) return true;
  }
  for (const entry of coterieAdvantages) {
    if (advantageOptionValue(entry, true) === trimmed) return true;
  }
  return false;
}

export function AdvantageSelectOptions({
  pcAdvantages,
  coterieAdvantages,
  isDisabled,
  placeholder = "—",
  freeFor,
}: {
  pcAdvantages: readonly ChronicleAdvantage[];
  coterieAdvantages: readonly ChronicleAdvantage[];
  isDisabled?: (value: string) => boolean;
  placeholder?: string;
  /** Override displayed free dots (chronicle minus other projects). */
  freeFor?: (entry: ChronicleAdvantage, coterie: boolean) => number;
}) {
  const sortedPc = sortAdvantagesForSelect(pcAdvantages);
  const sortedCoterie = sortAdvantagesForSelect(coterieAdvantages);
  const hasCategories =
    sortedPc.some((entry) => advantageCategoryOf(entry) != null) ||
    sortedCoterie.some((entry) => advantageCategoryOf(entry) != null);

  const ordered: { entry: ChronicleAdvantage; source: "pc" | "coterie" }[] = [];
  if (hasCategories) {
    const pushByCat = (source: "pc" | "coterie", cat: AdvantageCategory) => {
      const list = source === "pc" ? sortedPc : sortedCoterie;
      for (const entry of list) {
        if (advantageCategoryOf(entry) === cat) ordered.push({ entry, source });
      }
    };
    // Backgrounds (PC → coterie), then Merits (PC → coterie); uncategorized ride with backgrounds.
    pushByCat("pc", "background");
    for (const entry of sortedPc) {
      if (advantageCategoryOf(entry) == null) ordered.push({ entry, source: "pc" });
    }
    pushByCat("coterie", "background");
    for (const entry of sortedCoterie) {
      if (advantageCategoryOf(entry) == null) ordered.push({ entry, source: "coterie" });
    }
    pushByCat("pc", "merit");
    pushByCat("coterie", "merit");
  } else {
    for (const entry of sortedPc) ordered.push({ entry, source: "pc" });
    for (const entry of sortedCoterie) ordered.push({ entry, source: "coterie" });
  }

  return (
    <>
      <option value="">{placeholder}</option>
      {ordered.map(({ entry, source }) => {
        const value = advantageOptionValue(entry, source === "coterie");
        const cat = advantageCategoryOf(entry);
        const free = freeFor ? freeFor(entry, source === "coterie") : entry.free;
        const label =
          source === "coterie"
            ? `Coterie: ${entry.label || entry.name} (${free})`
            : `${entry.label || entry.name} (${free})`;
        return (
          <option
            key={`${source}:${value}`}
            value={value}
            disabled={isDisabled?.(value) || free <= 0}
            className={advantageOptionClass(source, cat)}
          >
            {label}
          </option>
        );
      })}
    </>
  );
}
