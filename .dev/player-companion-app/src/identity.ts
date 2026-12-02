export const CHARACTERS = [
  { key: "aishe", label: "Aishe" },
  { key: "blackCaesar", label: "Black Caesar" },
  { key: "fomorach", label: "Fomorach" },
  { key: "lordLucien", label: "Lord Lucien" },
  { key: "rashid", label: "Rashid" },
] as const;

export type CharacterKey = (typeof CHARACTERS)[number]["key"];

/** Login choice for the Project Dashboard / ST board — not a map-pin character. */
export const STORYTELLER_KEY = "storyteller" as const;
export type CompanionUser = CharacterKey | typeof STORYTELLER_KEY;

/** Seat order for the Storyteller strip (Red → Orange → Pink → Brown → Purple). */
export const ST_STRIP_CHARACTERS = [
  { key: "lordLucien", label: "Lord Lucien" },
  { key: "rashid", label: "Rashid" },
  { key: "aishe", label: "Aishe Tache" },
  { key: "fomorach", label: "Fomórach" },
  { key: "blackCaesar", label: "Black Caesar" },
] as const satisfies ReadonlyArray<{ key: CharacterKey; label: string }>;

/** TTS seat color name per PC (matches lib/constants.ttslua PlayerData). */
export const CHARACTER_SEAT_COLOR: Record<CharacterKey, string> = {
  lordLucien: "Red",
  rashid: "Orange",
  aishe: "Pink",
  fomorach: "Brown",
  blackCaesar: "Purple",
};

/** Hex for seat / strip / owner-border accents. */
export const SEAT_COLOR_HEX: Record<string, string> = {
  Pink: "#e85d9a",
  Red: "#e23b3b",
  Blue: "#3b7de2",
  Green: "#3d9b5f",
  Purple: "#9b3de2",
  Orange: "#e28a3b",
  Yellow: "#dbc772",
  White: "#d8d8d8",
  Brown: "#8b5a2b",
  Teal: "#2bb5a0",
  Black: "#dbc772",
};

export function characterSeatHex(key: CharacterKey): string {
  return SEAT_COLOR_HEX[CHARACTER_SEAT_COLOR[key]] ?? "#dbc772";
}

const USER_KEY = "tr-companion-user";
const SESSION_KEY = "tr-companion-session";

export function isCharacterKey(value: string | null): value is CharacterKey {
  return CHARACTERS.some((character) => character.key === value);
}

export function isCompanionUser(value: string | null): value is CompanionUser {
  return value === STORYTELLER_KEY || isCharacterKey(value);
}

export function isStoryteller(user: CompanionUser | null | undefined): boolean {
  return user === STORYTELLER_KEY;
}

export function characterLabel(key: CharacterKey): string {
  return CHARACTERS.find((character) => character.key === key)?.label ?? key;
}

export function companionUserLabel(user: CompanionUser): string {
  return user === STORYTELLER_KEY ? "Storyteller" : characterLabel(user);
}

export function readIdentity(search: string): { user: CompanionUser | null; session: string | null } {
  const params = new URLSearchParams(search);
  const fromUrl = params.get("user");
  const fromStore = window.localStorage.getItem(USER_KEY);
  const user = isCompanionUser(fromUrl)
    ? fromUrl
    : !fromUrl && isCompanionUser(fromStore)
      ? fromStore
      : null;
  const session = params.get("session") || window.localStorage.getItem(SESSION_KEY);
  return { user, session };
}

export function rememberIdentity(user: CompanionUser, session: string | null) {
  window.localStorage.setItem(USER_KEY, user);
  if (session) window.localStorage.setItem(SESSION_KEY, session);
}

export function forgetCharacter() {
  window.localStorage.removeItem(USER_KEY);
}

/** Keep map pin selection in the address when the character (or Storyteller) changes. */
export function identitySearch(user: CompanionUser, session: string | null): string {
  const params = new URLSearchParams(window.location.search);
  params.set("user", user);
  if (session) params.set("session", session);
  else params.delete("session");
  const query = params.toString();
  return query ? `?${query}` : "";
}
