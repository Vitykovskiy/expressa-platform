import { randomUUID } from "node:crypto";
import { fileURLToPath, URL } from "node:url";

import vue from "@vitejs/plugin-vue";
import { loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import vuetify from "vite-plugin-vuetify";
import { defineConfig } from "vitest/config";
import { version } from "./package.json";

const APP_NAME_PREFIXES = new Map([
  ["development", "[Dev]"],
  ["staging", "[Демо]"],
]);

export default defineConfig(({ mode }) => {
  const buildId = randomUUID();
  const { VITE_APP_ENV } = loadEnv(mode, process.cwd(), "VITE_APP_ENV");
  const namePrefix = APP_NAME_PREFIXES.get(VITE_APP_ENV) ?? "";
  const appName = `${namePrefix}Экспресса`;

  return {
    define: {
      "import.meta.env.APP_VERSION": JSON.stringify(version),
      "import.meta.env.APP_NAME": JSON.stringify(appName),
      "import.meta.env.APP_NAME_PREFIXED": Boolean(namePrefix),
    },
    server: {
      proxy: {
        "/api/v2": process.env.VITE_API_PROXY_TARGET ?? "http://localhost:3000",
        "/api/v3": process.env.VITE_API_PROXY_TARGET ?? "http://localhost:3000",
      },
    },
    plugins: [
      {
        name: "expressa-build",
        apply: "build",
        transformIndexHtml() {
          return [
            {
              tag: "meta",
              attrs: { name: "expressa-build", content: buildId },
              injectTo: "head",
            },
          ];
        },
        generateBundle(_, bundle) {
          const assets = Object.keys(bundle).filter((path) =>
            /^assets\/.+\.(js|css)$/.test(path),
          );

          this.emitFile({
            type: "asset",
            fileName: "build.json",
            source: JSON.stringify({ id: buildId, assets }),
          });
        },
      },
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
          name: appName,
          short_name: appName,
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
  };
});
