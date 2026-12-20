import { pathToFileURL } from "node:url";
import type { Plugin } from "vite";

const INLINE_SOURCE_MAP =
  /sourceMappingURL=data:application\/json(?:;charset=[^;,]+)?;base64,([A-Za-z0-9+/=]+)/g;

const WINDOWS_ABSOLUTE_PATH = /^[A-Za-z]:[\\/]/;

export const toFileSourceUrl = (source: string): string => {
  if (!source || source.includes("://") || source.startsWith("file:")) {
    return source;
  }

  if (WINDOWS_ABSOLUTE_PATH.test(source) || source.startsWith("/")) {
    return pathToFileURL(source).href;
  }

  return source;
};

export const rewriteCssSourceMapSources = (map: {
  file?: string;
  sources?: Array<string | null>;
}): boolean => {
  let changed = false;

  if (typeof map.file === "string") {
    const nextFile = toFileSourceUrl(map.file);
    if (nextFile !== map.file) {
      map.file = nextFile;
      changed = true;
    }
  }

  if (!Array.isArray(map.sources)) {
    return changed;
  }

  map.sources = map.sources.map((source) => {
    if (typeof source !== "string") {
      return source;
    }
    const nextSource = toFileSourceUrl(source);
    if (nextSource !== source) {
      changed = true;
    }
    return nextSource;
  });

  return changed;
};

export const rewriteInlineCssSourceMaps = (code: string): string =>
  code.replace(INLINE_SOURCE_MAP, (match, encoded: string) => {
    const map = JSON.parse(Buffer.from(encoded, "base64").toString("utf8")) as {
      file?: string;
      sources?: Array<string | null>;
    };
    if (!rewriteCssSourceMapSources(map)) {
      return match;
    }
    const nextEncoded = Buffer.from(JSON.stringify(map), "utf8").toString("base64");
    return match.replace(encoded, nextEncoded);
  });

export const cssSourceMapFileUrls = (): Plugin => ({
  name: "toronto-rising-css-sourcemap-file-urls",
  apply: "serve",
  enforce: "post",
  transform(code, id) {
    if (!id.includes(".scss") && !id.includes(".css") && !id.includes(".sass")) {
      return null;
    }
    if (!code.includes("sourceMappingURL=data:application/json")) {
      return null;
    }
    const rewritten = rewriteInlineCssSourceMaps(code);
    return rewritten === code ? null : rewritten;
  }
});
