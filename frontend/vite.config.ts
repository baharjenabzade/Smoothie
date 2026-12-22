import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": { target: process.env.SMOOTHIE_API ?? "http://127.0.0.1:8010", changeOrigin: false, ws: true } },
  },
  build: {
    target: "es2022", cssCodeSplit: true,
    // React and the router change rarely: their own file stays cached in browsers across deploys
    rolldownOptions: { output: { advancedChunks: { groups: [{ name: "vendor", test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ }] } } },
  },
  test: { environment: "jsdom", globals: false },
});
