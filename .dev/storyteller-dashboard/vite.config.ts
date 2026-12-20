import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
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
