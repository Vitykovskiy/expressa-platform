import { registerSW } from "virtual:pwa-register";

export function registerPwa(): void {
  if (!import.meta.env.PROD) {
    return;
  }

  // Open documents keep their release; the next launch reads a fresh shell.
  registerSW({ immediate: true, onNeedReload: () => undefined });
}
