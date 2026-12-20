import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  rewriteCssSourceMapSources,
  rewriteInlineCssSourceMaps,
  toFileSourceUrl
} from "./cssSourceMapFileUrls";

describe("CSS source map file URLs", () => {
  it("turns a Windows absolute SCSS path into a file URL Chrome can map", () => {
    const source = "D:/Projects/.CODING/toronto-rising-tts/.dev/storyteller-dashboard/src/client/styles/_lab.scss";
    expect(toFileSourceUrl(source)).toBe(pathToFileURL(source).href);
    expect(toFileSourceUrl(source).startsWith("file:")).toBe(true);
  });

  it("leaves relative and already-qualified sources alone", () => {
    expect(toFileSourceUrl("_lab.scss")).toBe("_lab.scss");
    expect(toFileSourceUrl("file:///D:/dash/_lab.scss")).toBe("file:///D:/dash/_lab.scss");
    expect(toFileSourceUrl("http://127.0.0.1:8788/src/client/styles/_lab.scss")).toBe(
      "http://127.0.0.1:8788/src/client/styles/_lab.scss"
    );
  });

  it("rewrites inline Vite CSS source maps used by the dashboard", () => {
    const map = {
      version: 3,
      file: "D:/dash/src/client/styles/styles.scss",
      sources: [
        "D:/dash/src/client/styles/_lab.scss",
        "D:/dash/src/client/styles/_shared.scss"
      ],
      sourcesContent: ["lab", "shared"],
      mappings: "AAAA"
    };
    const encoded = Buffer.from(JSON.stringify(map), "utf8").toString("base64");
    const rewritten = rewriteInlineCssSourceMaps(
      `export default "";\n/*# sourceMappingURL=data:application/json;base64,${encoded} */`
    );
    const nextEncoded = rewritten.match(/base64,([A-Za-z0-9+/=]+)/)?.[1];
    expect(nextEncoded).toBeTruthy();
    const nextMap = JSON.parse(Buffer.from(nextEncoded ?? "", "base64").toString("utf8")) as typeof map;
    expect(nextMap.sources).toEqual([
      pathToFileURL("D:/dash/src/client/styles/_lab.scss").href,
      pathToFileURL("D:/dash/src/client/styles/_shared.scss").href
    ]);
    expect(nextMap.sourcesContent).toEqual(["lab", "shared"]);
    expect(rewriteCssSourceMapSources(nextMap)).toBe(false);
  });
});
