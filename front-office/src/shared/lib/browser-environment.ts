import type {
  Browser,
  BrowserEnvironment,
  BrowserHints,
  Platform,
} from "./browser-environment.types";

export function readBrowserEnvironment(): BrowserEnvironment {
  const { userAgent, maxTouchPoints, userAgentData, standalone }: BrowserHints =
    navigator;
  const android =
    /Android/i.test(userAgent) || userAgentData?.platform === "Android";
  const mac = /Macintosh/.test(userAgent);
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (mac && maxTouchPoints > 1);
  const platform = identifyPlatform(ios, android, mac);
  const iosVersion = /(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)_(\d+)/.exec(
    userAgent,
  );
  const oldAppleMobile =
    platform === "ios" &&
    iosVersion !== null &&
    (Number(iosVersion[1]) < 16 ||
      (Number(iosVersion[1]) === 16 && Number(iosVersion[2]) < 4));

  return {
    platform,
    browser: identifyBrowser(userAgent, userAgentData),
    standalone:
      standalone === true ||
      window.matchMedia(
        "(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)",
      ).matches,
    oldAppleMobile,
    thirdPartyAppleInstall:
      platform === "ios" && iosVersion !== null && !oldAppleMobile,
  };
}

function identifyPlatform(
  ios: boolean,
  android: boolean,
  mac: boolean,
): Platform {
  if (ios) {
    return android ? "other" : "ios";
  }

  if (android) {
    return "android";
  }

  return mac ? "mac" : "other";
}

function identifyBrowser(
  userAgent: string,
  hints: BrowserHints["userAgentData"],
): Browser {
  if (
    /; wv\b|\b(?:FBAN|FBAV|Instagram|GSA|MicroMessenger|TikTok|Snapchat|Telegram|Line)\b/i.test(
      userAgent,
    )
  ) {
    return "embedded";
  }

  if (/SamsungBrowser\//i.test(userAgent)) {
    return "samsung";
  }

  if (/(?:Firefox|FxiOS)\//i.test(userAgent)) {
    return "firefox";
  }

  if (
    /(?:EdgA?|EdgiOS|OP[Ri]|Vivaldi|YaBrowser|DuckDuckGo|UCBrowser|HuaweiBrowser|MiuiBrowser|Silk|Brave)\//i.test(
      userAgent,
    )
  ) {
    return "other";
  }

  if (/CriOS\//i.test(userAgent)) {
    return "chrome";
  }

  if (/Chrome\//i.test(userAgent)) {
    const brands = hints?.brands;

    return brands?.length &&
      !brands.some(({ brand }) => brand === "Google Chrome")
      ? "other"
      : "chrome";
  }

  return /Version\/[\d.]+.*Safari\//.test(userAgent) ? "safari" : "other";
}
