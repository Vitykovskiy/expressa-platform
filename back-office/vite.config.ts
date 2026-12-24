import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import type { Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { version } from "./package.json";
import {
  API_PROXY_TARGET,
  APP_NAME_PREFIXES,
  DEVELOPMENT_HOST,
  DEVELOPMENT_PORT,
  WEB_MANIFEST_FILE,
} from "./vite.config.constants";

function brandedManifest(source: string): Plugin {
  const manifestPath = `/${WEB_MANIFEST_FILE}`;

  return {
    name: "expressa-web-manifest",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split("?", 1)[0] !== manifestPath) {
          next();

          return;
        }

        response.setHeader("Content-Type", "application/manifest+json");
        response.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: WEB_MANIFEST_FILE, source });
    },
  };
}

export default defineConfig(({ mode }) => {
  const buildId = randomUUID();
  const { VITE_APP_ENV } = loadEnv(mode, process.cwd(), "VITE_APP_ENV");
  const namePrefix = APP_NAME_PREFIXES.get(VITE_APP_ENV) ?? "";
  const manifest = JSON.parse(
    readFileSync(
      new URL(`./public/${WEB_MANIFEST_FILE}`, import.meta.url),
      "utf8",
    ),
  ) as { name: string };
  const appName = `${namePrefix}${manifest.name}`;
  const manifestSource = JSON.stringify({
    ...manifest,
    name: appName,
    short_name: appName,
  });

  return {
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
      brandedManifest(manifestSource),
    ],
    define: {
      "import.meta.env.APP_VERSION": JSON.stringify(version),
      "import.meta.env.APP_NAME": JSON.stringify(appName),
      "import.meta.env.APP_BASE_NAME": JSON.stringify(manifest.name),
      "import.meta.env.APP_NAME_PREFIXED": Boolean(namePrefix),
    },
    server: {
      host: DEVELOPMENT_HOST,
      port: DEVELOPMENT_PORT,
      strictPort: true,
      proxy: {
        "/api": process.env.VITE_API_PROXY_TARGET ?? {
          target: API_PROXY_TARGET,
          changeOrigin: false,
        },
      },
    },
  };
});
