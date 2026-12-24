export type Platform = "ios" | "android" | "mac" | "other";
export type Browser =
  "embedded" | "chrome" | "firefox" | "samsung" | "safari" | "other";
export type BrowserEnvironment = {
  platform: Platform;
  browser: Browser;
  standalone: boolean;
  oldAppleMobile: boolean;
  thirdPartyAppleInstall: boolean;
};
export type BrowserHints = Navigator & {
  standalone?: boolean;
  userAgentData?: { platform?: string; brands?: readonly { brand: string }[] };
};
