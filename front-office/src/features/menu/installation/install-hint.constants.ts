import type { InjectionKey } from "vue";
import type { InstallBrowser, InstallHint } from "./install-hint.types";

export const installHintKey: InjectionKey<InstallHint> = Symbol("menu-install");
export const installDismissalKey = "expressa:menu-install:hidden";

export const browserNames: Record<InstallBrowser, string> = {
  telegram: "Telegram",
  safari: "Safari",
  chrome: "Chrome",
  firefox: "Firefox",
  samsung: "Samsung Internet",
};
