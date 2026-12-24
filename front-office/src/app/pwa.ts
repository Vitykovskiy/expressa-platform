import { registerSW } from "virtual:pwa-register";

export function registerPwa(): void {
  if (!import.meta.env.PROD) {
    return;
  }

  // Активация precache не должна перезагружать окна с незавершённой работой.
  const activate = registerSW({
    immediate: true,
    onNeedRefresh: () => void activate(false),
    onNeedReload: () => undefined,
  });
}
