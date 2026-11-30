import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Listen on all interfaces so the published port reaches the container; bound to 127.0.0.1 by Compose.
  server: { host: "0.0.0.0", port: 5173, strictPort: true },
});
