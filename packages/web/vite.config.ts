import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Listen on all interfaces so the published port reaches the container; bound to 127.0.0.1 by Compose.
  server: { host: "0.0.0.0", port: 5173, strictPort: true },
  test: { environment: "jsdom", setupFiles: ["src/testing/setup.ts"] },
});
