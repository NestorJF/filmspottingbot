import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// In development the API runs on :8000 (`uv run filmspotting serve`); in production FastAPI serves dist/.
const API = process.env.FILMSPOTTING_API ?? "http://127.0.0.1:8000";
const apiPaths = ["/auth", "/chat", "/history", "/outputs"];

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: Object.fromEntries(apiPaths.map((path) => [path, { target: API, changeOrigin: true }])),
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
  },
});
