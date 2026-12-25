import { computed, onMounted, onScopeDispose, watch } from "vue";
import { provideUpdateBlockers } from "../shared/useUpdateBlocker";
import {
  BUILD_CHECK_INTERVAL_MS,
  BUILD_FETCH_TIMEOUT_MS,
} from "./useAppUpdate.constants";
import { navigateToBuild, waitingForRetry } from "./update-navigation";

export function useAppUpdate(isBusy: () => boolean): void {
  if (!import.meta.env.PROD) {
    return;
  }

  const current = document
    .querySelector('meta[name="expressa-build"]')
    ?.getAttribute("content");

  if (!current) {
    return;
  }

  const hasDraft = provideUpdateBlockers();
  const blocked = computed(() => isBusy() || hasDraft());
  let pending: string | null = null;
  let checking = false;
  let leaving = false;
  let interval: ReturnType<typeof setInterval> | undefined;
  const lifetime = new AbortController();

  function visible() {
    return (
      !leaving &&
      !lifetime.signal.aborted &&
      document.visibilityState === "visible" &&
      navigator.onLine
    );
  }

  async function check() {
    if (checking || !visible()) {
      return;
    }

    checking = true;

    const request = new AbortController();
    const abort = () => request.abort();
    const timeout = setTimeout(abort, BUILD_FETCH_TIMEOUT_MS);

    lifetime.signal.addEventListener("abort", abort);

    try {
      const build = await readBuild(request.signal);

      if (build.id === current) {
        pending = null;

        return;
      }

      if (waitingForRetry(build.id)) {
        return;
      }

      if (pending !== build.id || !blocked.value) {
        pending = null;
        // Workbox параллельно обновляет кеш для следующего запуска.
        void navigator.serviceWorker
          ?.getRegistration()
          .then((registration) => registration?.update())
          .catch(() => undefined);
        await Promise.all(
          build.assets.map((path) => prepareAsset(path, request.signal)),
        );
        pending = build.id;
      }

      if (blocked.value || !visible()) {
        return;
      }

      // За время загрузки могли начаться ввод, новая поставка или откат.
      const shell = await fetch("/index.html?build=" + build.id, {
        cache: "no-store",
        signal: request.signal,
      });

      if (
        !shell.ok ||
        !(await shell.text()).includes(build.id) ||
        blocked.value ||
        !visible()
      ) {
        return;
      }

      navigateToBuild(build.id);
      leaving = true;
    } catch {
      // При частичной поставке или сбое сети следующая проверка повторит попытку.
      pending = null;
    } finally {
      clearTimeout(timeout);
      lifetime.signal.removeEventListener("abort", abort);
      request.abort();
      checking = false;
    }
  }

  watch(
    blocked,
    (busy) => {
      if (!busy && pending !== null) {
        void check();
      }
    },
    { flush: "post" },
  );

  onMounted(() => {
    const options = { signal: lifetime.signal };

    const checkNow = () => void check();

    window.addEventListener("online", checkNow, options);
    window.addEventListener(
      "pageshow",
      (event) => {
        if (event.persisted) {
          leaving = false;
        }

        checkNow();
      },
      options,
    );
    document.addEventListener("visibilitychange", checkNow, options);
    interval = setInterval(checkNow, BUILD_CHECK_INTERVAL_MS);
    checkNow();
  });

  onScopeDispose(() => {
    lifetime.abort();
    clearInterval(interval);
  });
}

async function readBuild(signal: AbortSignal) {
  const response = await fetch("/build.json?ts=" + Date.now(), {
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error("Build unavailable");
  }

  const data: unknown = await response.json();

  if (
    typeof data !== "object" ||
    data === null ||
    !("id" in data) ||
    typeof data.id !== "string" ||
    !/^[a-f0-9-]{36}$/.test(data.id) ||
    !("assets" in data) ||
    !Array.isArray(data.assets) ||
    data.assets.length === 0
  ) {
    throw new Error("Invalid build metadata");
  }

  return { id: data.id, assets: data.assets as unknown[] };
}

async function prepareAsset(path: unknown, signal: AbortSignal) {
  if (typeof path !== "string" || !/^assets\/[\w.-]+\.(js|css)$/.test(path)) {
    throw new Error("Invalid build asset");
  }

  const response = await fetch("/" + path, { signal, redirect: "error" });
  const type = response.headers.get("Content-Type") ?? "";
  const expected = path.endsWith(".css") ? "text/css" : "javascript";

  if (
    !response.ok ||
    !type.includes(expected) ||
    (await response.arrayBuffer()).byteLength === 0
  ) {
    throw new Error("Incomplete build");
  }
}
