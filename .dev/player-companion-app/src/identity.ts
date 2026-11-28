export const CHARACTERS = [
  { key: "aishe", label: "Aishe" },
  { key: "blackCaesar", label: "Black Caesar" },
  { key: "fomorach", label: "Fomorach" },
  { key: "lordLucien", label: "Lord Lucien" },
  { key: "rashid", label: "Rashid" },
] as const;

export type CharacterKey = (typeof CHARACTERS)[number]["key"];

const USER_KEY = "tr-companion-user";
const SESSION_KEY = "tr-companion-session";

export function isCharacterKey(value: string | null): value is CharacterKey {
  return CHARACTERS.some((character) => character.key === value);
}

export function characterLabel(key: CharacterKey): string {
  return CHARACTERS.find((character) => character.key === key)?.label ?? key;
}

export function readIdentity(search: string): { user: CharacterKey | null; session: string | null } {
  const params = new URLSearchParams(search);
  const fromUrl = params.get("user");
  const fromStore = window.localStorage.getItem(USER_KEY);
  const user = isCharacterKey(fromUrl) ? fromUrl : !fromUrl && isCharacterKey(fromStore) ? fromStore : null;
  const session = params.get("session") || window.localStorage.getItem(SESSION_KEY);
  return { user, session };
}

export function rememberIdentity(user: CharacterKey, session: string | null) {
  window.localStorage.setItem(USER_KEY, user);
  if (session) window.localStorage.setItem(SESSION_KEY, session);
}

export function forgetCharacter() {
  window.localStorage.removeItem(USER_KEY);
}

/** Keep map pin selection in the address when the character changes. */
export function identitySearch(user: CharacterKey, session: string | null): string {
  const params = new URLSearchParams(window.location.search);
  params.set("user", user);
  if (session) params.set("session", session);
  else params.delete("session");
  const query = params.toString();
  return query ? `?${query}` : "";
}
