/**
 * Loads the character lists a deck prompt can ask about.
 * The live companion snapshot wins. The stock fixture fills any list the snapshot does not have,
 * which is what local dev uses before a Dashboard push lands in this worker's store.
 */

import { devChronicleFixture } from "../scripts/dev-chronicle-fixture";
import { sheetFromChronicle, type DeckSheet } from "../src/deck/engine/sheet";
import { readChronicle } from "./chronicleStore.js";
import { CHARACTER_LABEL, DEFAULT_SESSION_CODE, type CharacterKey } from "./sessions";

const BY_LABEL: Record<string, CharacterKey> = {
  "lord lucien": "lordLucien",
  "lord lucien st. clair": "lordLucien",
  rashid: "rashid",
  "rashid abdulrahman": "rashid",
  aishe: "aishe",
  "aishe tache": "aishe",
  "fomórach": "fomorach",
  fomorach: "fomorach",
  "black caesar": "blackCaesar",
  'henri "black" caesar': "blackCaesar",
};

for (const [key, label] of Object.entries(CHARACTER_LABEL) as [CharacterKey, string][]) {
  BY_LABEL[label.toLowerCase()] = key;
}

export function charKeyFromLabel(label: string): CharacterKey | null {
  return BY_LABEL[label.trim().toLowerCase()] ?? null;
}

function prefer(live: readonly string[], stock: readonly string[]): string[] {
  return live.length > 0 ? [...live] : [...stock];
}

export async function loadDeckSheet(
  env: { SESSION_PINS?: KVNamespace },
  charKey: string,
  playerLabel = "",
): Promise<DeckSheet> {
  const key = (charKey || charKeyFromLabel(playerLabel) || "") as CharacterKey;
  const stock = sheetFromChronicle(devChronicleFixture(DEFAULT_SESSION_CODE), key);
  let liveDoc: unknown = null;
  try {
    liveDoc = await readChronicle(env, DEFAULT_SESSION_CODE);
  } catch {
    liveDoc = null;
  }
  if (!liveDoc) return stock;
  const live = sheetFromChronicle(liveDoc, key);
  return {
    // Live chronicle wins when present; otherwise keep the offline fixture session number
    // so Queued Effects can resolve "Session after next" into an exact Session name.
    sessionNum: live.sessionNum ?? stock.sessionNum,
    presentDay: live.presentDay ?? stock.presentDay,
    status: live.status.length > 0 ? live.status : stock.status,
    convictions: prefer(live.convictions, stock.convictions),
    tenets: prefer(live.tenets, stock.tenets),
    disciplines: live.disciplines.length > 0 ? live.disciplines : stock.disciplines,
    conditions: live.conditions,
    domainBenefits: live.domainBenefits,
  };
}
