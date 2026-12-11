/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { authorizeStorytellerMutation } from "./storytellerAuth";

describe("authorizeStorytellerMutation", () => {
  it("allows the host secret always", () => {
    expect(authorizeStorytellerMutation({
      hostOk: true, role: "", token: "", projectStTokens: ["a"],
    })).toBe(true);
  });

  it("allows an empty project library for Storyteller bootstrap without a token", () => {
    expect(authorizeStorytellerMutation({
      hostOk: false, role: "storyteller", token: "", projectStTokens: [],
    })).toBe(true);
  });

  it("requires a matching ST token once projects exist", () => {
    expect(authorizeStorytellerMutation({
      hostOk: false, role: "storyteller", token: "", projectStTokens: ["st-1"],
    })).toBe(false);
    expect(authorizeStorytellerMutation({
      hostOk: false, role: "storyteller", token: "wrong", projectStTokens: ["st-1"],
    })).toBe(false);
    expect(authorizeStorytellerMutation({
      hostOk: false, role: "storyteller", token: "st-1", projectStTokens: ["st-1"],
    })).toBe(true);
  });

  it("rejects an explicit non-storyteller role", () => {
    expect(authorizeStorytellerMutation({
      hostOk: false, role: "player", token: "st-1", projectStTokens: ["st-1"],
    })).toBe(false);
  });
});
