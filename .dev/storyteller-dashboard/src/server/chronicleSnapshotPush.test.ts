import { describe, expect, it, vi } from "vitest";
import { pushChronicleSnapshot } from "./chronicleSnapshotPush.js";
import type { ChronicleSnapshot } from "../shared/chronicleSnapshot.js";

const sample = (): ChronicleSnapshot => ({
  schemaVersion: 1,
  sessionCode: "tts-tr",
  updatedAt: "2026-11-30T00:00:00.000Z",
  source: "offline",
  presentDay: null,
  sources: [],
  pcs: {},
  coterie: { domainControl: [] },
  advantages: {},
  projects: [],
  compulsions: { clans: {}, names: [] },
  chronicleTenets: {},
});

describe("pushChronicleSnapshot", () => {
  it("POSTs with x-host-secret and skips identical payloads", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const config = {
      endpointBase: "https://companion.example",
      sessionCode: "tts-tr",
      hostSecret: "host-secret",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    };
    const first = await pushChronicleSnapshot(config, sample());
    expect(first.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe("https://companion.example/api/session/tts-tr/chronicle");
    expect((init as RequestInit).headers).toMatchObject({
      "x-host-secret": "host-secret",
      "Content-Type": "application/json",
    });

    const second = await pushChronicleSnapshot(config, sample());
    expect(second.skipped).toBe(true);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
