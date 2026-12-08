import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    // The preview proxy serves under a dynamic host; allow it.
    allowedHosts: true,
    hmr: { clientPort: 443, protocol: "wss" },
  },
  build: { target: "es2020" },
});
