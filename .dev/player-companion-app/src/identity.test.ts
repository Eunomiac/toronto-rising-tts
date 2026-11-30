/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  identitySearch,
  isCharacterKey,
  isCompanionUser,
  readIdentity,
  rememberIdentity,
  STORYTELLER_KEY,
} from "./identity";

function installStorage() {
  const data = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
      removeItem: (key: string) => { data.delete(key); },
      clear: () => { data.clear(); },
    },
  });
}

beforeEach(installStorage);

afterEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("character entry", () => {
  it("accepts a named character in the address", () => {
    expect(readIdentity("?session=tts-tr&user=aishe")).toEqual({
      user: "aishe",
      session: "tts-tr",
    });
  });

  it("rejects an unknown name", () => {
    expect(isCharacterKey("someone")).toBe(false);
    expect(readIdentity("?user=someone").user).toBeNull();
  });

  it("uses the remembered character when the address does not name one", () => {
    rememberIdentity("rashid", "tts-tr");
    expect(readIdentity("").user).toBe("rashid");
    expect(readIdentity("").session).toBe("tts-tr");
  });

  it("keeps the session when a character is chosen", () => {
    window.history.replaceState(null, "", "/?session=tts-tr");
    expect(identitySearch("lordLucien", "tts-tr")).toBe("?session=tts-tr&user=lordLucien");
  });

  it("accepts Storyteller as a login choice for the Project Dashboard", () => {
    expect(isCompanionUser(STORYTELLER_KEY)).toBe(true);
    expect(isCharacterKey(STORYTELLER_KEY)).toBe(false);
    expect(readIdentity(`?user=${STORYTELLER_KEY}&session=tts-tr`)).toEqual({
      user: STORYTELLER_KEY,
      session: "tts-tr",
    });
  });
});
