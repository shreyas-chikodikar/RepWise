import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  cacheDir: mode === "browser-test" ? "node_modules/.vite-browser-test" : undefined,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src/offline",
      filename: "sw.ts",
      injectRegister: false,
      registerType: "prompt",
      // Protected previews need the same session cookie on the first manifest request.
      useCredentials: true,
      includeManifestIcons: false,
      manifest: {
        id: "/",
        name: "RepWise Workout Tracker",
        short_name: "RepWise",
        description: "Plan and track your workouts on this device.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        lang: "en",
        theme_color: "#101114",
        background_color: "#101114",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      injectManifest: {
        rollupFormat: "iife",
        globPatterns: [
          "index.html",
          "assets/**/*.{css,js,woff2,svg,webp,png}",
          "*.png",
          "manifest.webmanifest",
        ],
        manifestTransforms: [
          async (entries) => {
            // An interrupted deployment must never mix assets from two builds.
            for (const entry of entries) {
              const bytes = await readFile(join("dist", entry.url));
              entry.integrity = `sha256-${createHash("sha256").update(bytes).digest("base64")}`;
            }
            return { manifest: entries, warnings: [] };
          },
        ],
      },
    }),
  ],
  test: {
    css: { include: [/palette\.css/] },
  },
}));
