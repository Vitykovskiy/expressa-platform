import { computed, ref, shallowRef, type App } from "vue";
import { readBrowserEnvironment } from "@/shared/lib/browser-environment";
import { installDismissalKey, installHintKey } from "./install-hint.constants";
import type { InstallGuide, InstallPromptEvent } from "./install-hint.types";

function getInstallGuide(): InstallGuide | null {
  const { platform, browser, standalone, thirdPartyAppleInstall } =
    readBrowserEnvironment();

  if (
    standalone ||
    window.top !== window ||
    (platform !== "android" && platform !== "ios")
  ) {
    return null;
  }

  const appleDevice = /iPad|Macintosh/.test(navigator.userAgent)
    ? "iPad"
    : "iPhone";

  // Telegram может выглядеть как Chrome или Safari. Источник ссылки сам по себе
  // не означает, что человек всё ещё во встроенном браузере.
  if (
    "TelegramWebviewProxy" in window ||
    "TelegramWebview" in window ||
    /\bTelegram\b/i.test(navigator.userAgent)
  ) {
    return {
      device: platform === "ios" ? appleDevice : "Android",
      browser: "telegram",
    };
  }

  if (
    !window.isSecureContext ||
    !("serviceWorker" in navigator) ||
    !document.querySelector('link[rel~="manifest"][href]')
  ) {
    return null;
  }

  if (platform === "ios") {
    if (
      browser === "safari" ||
      (thirdPartyAppleInstall &&
        (browser === "chrome" || browser === "firefox"))
    ) {
      return { device: appleDevice, browser };
    }
  } else if (
    browser === "firefox" ||
    browser === "samsung" ||
    (browser === "chrome" && "onbeforeinstallprompt" in window)
  ) {
    return { device: "Android", browser };
  }

  return null;
}

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(installDismissalKey) === "1";
  } catch {
    return false;
  }
}

function isInstallPrompt(event: Event): event is InstallPromptEvent {
  return (
    "prompt" in event &&
    typeof event.prompt === "function" &&
    "userChoice" in event
  );
}

// Браузер может прислать одноразовое приглашение ещё до загрузки категорий.
export function provideInstallHint(app: App): void {
  const guide = getInstallGuide();

  if (!guide || wasDismissed()) {
    return;
  }

  const visible = ref(true);
  const pending = ref(false);
  const deferred = shallowRef<InstallPromptEvent | null>(null);
  const lifetime = new AbortController();
  let promptUsed = false;

  function dismiss(): void {
    visible.value = false;
    deferred.value = null;
    lifetime.abort();

    try {
      localStorage.setItem(installDismissalKey, "1");
    } catch {
      // При закрытом хранилище выбор действует до перезагрузки страницы.
    }
  }

  function capturePrompt(event: Event): void {
    if (!isInstallPrompt(event)) {
      return;
    }

    event.preventDefault();

    // Chrome может повторить событие сразу после отмены системного окна.
    if (!promptUsed) {
      deferred.value = event;
    }
  }

  async function showPrompt(): Promise<boolean> {
    const event = deferred.value;

    if (!event || pending.value) {
      return false;
    }

    promptUsed = true;
    deferred.value = null;
    pending.value = true;

    try {
      await event.prompt();
      const choice = await event.userChoice;

      if (choice.outcome === "accepted") {
        dismiss();
      }

      return true;
    } catch {
      // Просроченное приглашение не повторяем. Остаётся ручная инструкция.
      return false;
    } finally {
      pending.value = false;
    }
  }

  const options = { signal: lifetime.signal };

  if (guide.device === "Android" && guide.browser === "chrome") {
    window.addEventListener("beforeinstallprompt", capturePrompt, options);
  }

  window.addEventListener("appinstalled", dismiss, options);
  app.onUnmount(() => lifetime.abort());
  app.provide(installHintKey, {
    guide,
    visible,
    pending,
    canPrompt: computed(() => deferred.value !== null),
    showPrompt,
    dismiss,
  });
}
