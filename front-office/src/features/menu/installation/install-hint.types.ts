import type { Component, Ref } from "vue";

export type InstallBrowser =
  "telegram" | "safari" | "chrome" | "firefox" | "samsung";

export type InstallGuide =
  | { device: "iPhone" | "iPad"; browser: Exclude<InstallBrowser, "samsung"> }
  | { device: "Android"; browser: Exclude<InstallBrowser, "safari"> };

export interface ToolbarExample {
  leading: Component;
  target: Component;
  caption: string;
}

export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface InstallHint {
  guide: InstallGuide;
  visible: Readonly<Ref<boolean>>;
  canPrompt: Readonly<Ref<boolean>>;
  pending: Readonly<Ref<boolean>>;
  showPrompt(): Promise<boolean>;
  dismiss(): void;
}
