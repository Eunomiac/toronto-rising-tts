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
    expect(readIdentity("?user=aishe")).toEqual({ user: "aishe" });
  });

  it("rejects an unknown name", () => {
    expect(isCharacterKey("someone")).toBe(false);
    expect(readIdentity("?user=someone").user).toBeNull();
  });

  it("uses the remembered character when the address does not name one", () => {
    rememberIdentity("rashid");
    expect(readIdentity("").user).toBe("rashid");
  });

  it("writes the character without a session query param", () => {
    window.history.replaceState(null, "", "/?session=tts-tr&focus=proj-1");
    expect(identitySearch("lordLucien")).toBe("?focus=proj-1&user=lordLucien");
  });

  it("accepts Storyteller as a login choice for the Project Dashboard", () => {
    expect(isCompanionUser(STORYTELLER_KEY)).toBe(true);
    expect(isCharacterKey(STORYTELLER_KEY)).toBe(false);
    expect(readIdentity(`?user=${STORYTELLER_KEY}`)).toEqual({
      user: STORYTELLER_KEY,
    });
  });

  it("clears a legacy remembered session key on login", () => {
    window.localStorage.setItem("tr-companion-session", "old-code");
    rememberIdentity("aishe");
    expect(window.localStorage.getItem("tr-companion-session")).toBeNull();
  });
});
