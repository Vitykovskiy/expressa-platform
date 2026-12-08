export const APP_SHELL_PATH = "/index.html";
export const CACHED_LAUNCH_NETWORK_TIMEOUT_MS = 2500;
export const PRECACHE_URL_OPTIONS = {
  directoryIndex: APP_SHELL_PATH.slice(1),
  cleanURLs: true,
  ignoreURLParametersMatching: [/^utm_/, /^fbclid$/],
};
