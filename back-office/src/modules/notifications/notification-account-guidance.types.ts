export type GuidanceStep = readonly (string | { command: string })[];

export type Platform = "ios" | "android" | "mac" | "other";
export type Browser =
  "embedded" | "chrome" | "firefox" | "samsung" | "safari" | "other";
export type AccountBrowser = {
  platform: Platform;
  browser: Browser;
  standalone: boolean;
  oldAppleMobile: boolean;
};
export type BrowserHints = Navigator & {
  standalone?: boolean;
  userAgentData?: { platform?: string; brands?: readonly { brand: string }[] };
};
