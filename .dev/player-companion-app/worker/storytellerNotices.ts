import type { GameState } from "../src/deck/engine/types";
import {
  CHARACTER_LABEL,
  isCharacterKey,
  sessionOwnerLabel,
  type CharacterKey,
  type SessionRecord,
  type StorytellerNotice,
} from "./sessions";

export type NoticeDraft = { id: string; text: string; chosenProject?: string; literal?: boolean };

// Base post-game notices from [CPL] Cards. Enhanced cards still use the
// Storyteller directions carried by their queued catalog entry.
const baseNotices: Readonly<Partial<Record<number, string>>> = {
  14: "Prepare a Rush attempt by <PC.fullName> against <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project",
  16: "Create or reveal an NPC Project to <PC>.",
  21: "Reduce the Project Die of THREE NPC Projects by one.",
  24: "Choose the Ancilla-level NPC, or the group, whose ire <PC> has attracted.",
  31: "Prepare an NPC Project for <PC.fullName> to Hijack or Loot.",
  32: "Choose a random NPC who was unaware of this Project. That NPC now knows it.",
  49: "Halve the Project Die of an undiscovered NPC Project.",
  51: "Choose the two NPCs and the common goal that opposes this Project.",
};

export function deckNoticeDrafts(game: GameState): NoticeDraft[] {
  const cards = new Map(Object.values(game.cards).map((card) => [card.publicId, card]));
  return game.play.queue.flatMap<NoticeDraft>((effect, index) => {
    const replay = effect.replayId ? game.play.replays?.[effect.replayId] : undefined;
    const card = replay ? game.cards[replay.targetId] : cards.get(effect.id);
    if (effect.postGame) {
      let text = effect.postGame.notice;
      // Existing rooms can carry the older literal notice even after the choice was saved.
      if (card?.name === "Under the Bus" && text?.includes("the selected coterie-mate")) {
        const version = effect.styles.includes("enhanced") ? "enhanced" : "base";
        const saved = (replay?.effect ?? game.play.cardEffects?.[card.id])?.answers?.[version]?.[0];
        const chosen = saved && isCharacterKey(saved) ? CHARACTER_LABEL[saved]
          : effect.listDisplay.match(/^(.+?) Must Draw (?:a|an Enhanced) Complication$/i)?.[1];
        if (chosen) text = text.replace("the selected coterie-mate", () => chosen);
      }
      return text ? [{ id: `${game.id}:${effect.id}:${index}`, text, literal: true }] : [];
    }
    if (!card || card.negated || effect.styles.includes("negated")) return [];
    const instruction = effect.effectData?.instruction;
    const prompt = game.play.storytellerPrompts.find((entry) => entry.cardId === effect.id);
    if (typeof instruction !== "string" && !prompt) return [];
    const tagged = typeof instruction === "string"
      ? instruction.match(/<STORYTELLER NOTICE:\s*"([^"]+)">/i)?.[1]
        ?? instruction.match(/<ST NOTE>\s*(?:"([^"]+)"|([^\n]+))/i)?.slice(1).find(Boolean)?.trim()
      : undefined;
    const text = tagged || (!effect.styles.includes("enhanced") && baseNotices[card.index]) || prompt?.text;
    if (!text) return [];
    const chosenProject = text.includes("<CHOSEN_PROJECT.")
      ? effect.effectData?.choice : undefined;
    if (text.includes("<CHOSEN_PROJECT.") && typeof chosenProject !== "string") return [];
    return [{ id: `${game.id}:${effect.id}:${index}`, text, ...(typeof chosenProject === "string" ? { chosenProject } : {}) }];
  });
}

export function createStorytellerNotice(
  session: SessionRecord,
  draft: NoticeDraft,
  projects: readonly SessionRecord[],
  createdAt = Date.now(),
): StorytellerNotice | null {
  const chosen = draft.chosenProject
    ? projects.find((project) => project.id === draft.chosenProject && project.kind === "project-launch")
    : undefined;
  if (draft.chosenProject && !chosen?.draft) return null;
  const fullName = (row: SessionRecord) => {
    if (isCharacterKey(row.charKey)) {
      return row.charKey === "aishe" ? "Aishe Tache" : CHARACTER_LABEL[row.charKey];
    }
    return sessionOwnerLabel(row);
  };
  const notice = (draft.literal ? draft.text : draft.text
    .replace(/<PC(?:\.fullName)?>/gi, () => fullName(session))
    .replace(/<CHOSEN_PROJECT\.owner\.fullName>/gi, () => chosen ? fullName(chosen) : "")
    .replace(/<CHOSEN_PROJECT\.title>/gi, () => chosen?.draft?.title || "")).trim();
  if (!notice) return null;
  return { id: draft.id, player: session.charKey, project: session.id, notice, createdAt };
}
