import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { cssSourceMapFileUrls } from "./src/server/cssSourceMapFileUrls";

export default defineConfig({
  plugins: [react(), cssSourceMapFileUrls()],
  publicDir: "public",
  appType: "spa",
  css: {
    // DevTools can jump from a live rule to the authored .scss file.
    devSourcemap: true
  },
  build: {
    outDir: "dist/public",
    emptyOutDir: true
  }
});
