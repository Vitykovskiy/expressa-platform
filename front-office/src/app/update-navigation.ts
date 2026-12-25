import { RETRY_UPDATE_MS, UPDATE_QUERY } from "./useAppUpdate.constants";

// Считываем метку до запуска роутера. Даже при запрете sessionStorage
// устаревший ответ сети не должен запускать цикл немедленных перезагрузок.
const source = new URL(window.location.href);
const attempt = source.searchParams.get(UPDATE_QUERY);
const [target, timestamp] = attempt?.split(".") ?? [];

if (attempt && /^[a-f0-9-]{36}\.\d+$/.test(attempt)) {
  source.searchParams.delete(UPDATE_QUERY);
  window.history.replaceState(window.history.state, "", source);
}

export function waitingForRetry(id: string) {
  const age = Date.now() - Number(timestamp);

  return id === target && age >= 0 && age < RETRY_UPDATE_MS;
}

export function navigateToBuild(id: string) {
  const url = new URL(window.location.href);

  url.searchParams.set(UPDATE_QUERY, id + "." + Date.now());
  window.location.replace(url.href);
}
