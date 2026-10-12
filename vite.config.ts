/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.TOOL_PORT) || 3032,
    strictPort: true,
    host: true,
    fs: {
      // dev convenience: read the instructor app's data + drafts from the sibling repo
      allow: [".", ".."],
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
