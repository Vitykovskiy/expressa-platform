import { fileURLToPath, URL } from "node:url";

import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";
import vuetify from "vite-plugin-vuetify";
import { defineConfig } from "vitest/config";
import { version } from "./package.json";

export default defineConfig({
  define: {
    "import.meta.env.APP_VERSION": JSON.stringify(version),
  },
  server: {
    proxy: {
      "/api/v2": process.env.VITE_API_PROXY_TARGET ?? "http://localhost:3000",
      "/api/v3": process.env.VITE_API_PROXY_TARGET ?? "http://localhost:3000",
    },
  },
  plugins: [
    vue(),
    vuetify({ autoImport: true }),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src/app",
      filename: "push-notifications.ts",
      registerType: "prompt",
      injectManifest: {
        globPatterns: [
          "**/*.{js,wasm,css,html}",
          "assets/startup-kiosk-*.{gif,png}",
        ],
      },
      includeAssets: [
        "icon.svg",
        "icon-kiosk-192.png",
        "icon-kiosk-512.png",
        "notification-badge-kiosk-96.png",
        "notification-card-transparent-1.png",
      ],
      manifest: {
        name: "Экспресса",
        short_name: "Экспресса",
        theme_color: "#1847e8",
        background_color: "#1847e8",
        display: "standalone",
        icons: [
          {
            src: "icon-kiosk-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "icon-kiosk-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    exclude: ["**/node_modules/**", "scripts/**/*.spec.mjs"],
    server: {
      deps: {
        inline: ["vuetify"],
      },
    },
  },
});
