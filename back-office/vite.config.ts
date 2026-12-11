import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { version } from "./package.json";
import {
  API_PROXY_TARGET,
  DEVELOPMENT_HOST,
  DEVELOPMENT_PORT,
} from "./vite.config.constants";

export default defineConfig({
  plugins: [vue()],
  define: {
    "import.meta.env.APP_VERSION": JSON.stringify(version),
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
});
