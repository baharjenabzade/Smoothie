// Library build of src/design-system for /design-sync (Claude Design). Not used by the app build.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    assetsInlineLimit: 1024 * 1024, // inline the logo images so the bundle is self-contained
    outDir: "ds-dist",
    emptyOutDir: true,
    target: "es2022",
    cssCodeSplit: false,
    lib: { entry: "src/design-system/index.ts", formats: ["es"], fileName: () => "index.js", cssFileName: "style" },
    rollupOptions: { external: ["react", "react-dom", "react/jsx-runtime", "react-router-dom", "lucide-react"] },
  },
});
