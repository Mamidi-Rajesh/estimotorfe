import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { host: "127.0.0.1", port: 5179 },
  preview: { host: "127.0.0.1", port: 5179 },
  build: {
    chunkSizeWarningLimit: 600, // recharts alone is ~530 kB minified (150 kB gzip)
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ["recharts"],
          ui: ["@radix-ui/react-dialog", "@radix-ui/react-tabs", "@radix-ui/react-slot", "lucide-react", "zod"],
        },
      },
    },
  },
  test: { globals: true, environment: "jsdom", setupFiles: ["src/test/setup.ts"] },
});
