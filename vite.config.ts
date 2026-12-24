import { defineConfig } from "vite";

// base "./" makes every address relative, so the built game works in any folder or host.
export default defineConfig({
  base: "./",
  build: { chunkSizeWarningLimit: 5000, rolldownOptions: { output: { codeSplitting: false } } },
});
