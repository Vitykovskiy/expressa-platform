import snowAnimation from "./assets/startup-kiosk.gif";
import {
  reducedMotionQuery,
  startupCycleDurationMs,
  startupSessionKey,
  startupFadeDurationMs,
} from "./startup-splash.constants";

let firstCycle = Promise.resolve();

export function startStartupSplash(): void {
  try {
    if (sessionStorage.getItem(startupSessionKey)) {
      document.getElementById("startup-splash-artwork")?.remove();

      return;
    }

    sessionStorage.setItem(startupSessionKey, "1");
  } catch {
    // При закрытом хранилище запуск приложения всё равно должен завершиться.
  }

  document.getElementById("startup-splash-artwork")?.removeAttribute("hidden");
  firstCycle = playFirstCycle();
}

export function waitForStartupCycle(): Promise<void> {
  return firstCycle;
}

export async function dismissStartupSplash(): Promise<void> {
  const splash = document.getElementById("startup-splash");

  if (splash === null) {
    return;
  }

  if (
    document.getElementById("startup-splash-artwork") &&
    !window.matchMedia(reducedMotionQuery).matches
  ) {
    await splash.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: startupFadeDurationMs,
      easing: "ease-out",
      fill: "forwards",
    }).finished;
  }

  splash.remove();
}

export function showStartupFailure(error: unknown): void {
  console.error(error);
  document.getElementById("startup-splash-artwork")?.remove();
  document.getElementById("startup-splash-status")?.remove();
  document.getElementById("startup-splash-error")?.removeAttribute("hidden");
}

async function playFirstCycle(): Promise<void> {
  const artwork = document.getElementById("startup-splash-artwork");
  const motion = window.matchMedia(reducedMotionQuery);

  if (artwork === null || motion.matches) {
    return;
  }

  const snow = new Image();

  snow.alt = "";
  snow.className = "startup-splash__snow";
  snow.src = snowAnimation;

  try {
    await snow.decode();
  } catch {
    return;
  }

  if (!artwork.isConnected || motion.matches) {
    return;
  }

  artwork.append(snow);

  // Отсчёт начинается после отрисовки, чтобы загрузка GIF не сокращала первый показ.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() =>
        window.setTimeout(resolve, startupCycleDurationMs),
      );
    });
  });
}
