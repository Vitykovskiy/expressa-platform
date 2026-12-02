import { DEFAULT_API_BASE_URL, HTTP_NO_CONTENT } from "./request.constants";
import type { ApiRequestOptions, ApiResult } from "./request.types";

export async function requestApi(
  path: string,
  options: ApiRequestOptions,
): Promise<ApiResult> {
  const url = resolveApiUrl(path);

  if (url === null) {
    return { kind: "configuration-error" };
  }

  const headers = new Headers({ Accept: "application/json" });

  if (options.accessToken !== undefined) {
    headers.set("Authorization", `Bearer ${options.accessToken}`);
  }

  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (options.method === "GET") {
    return fetchWhileOnline(url, headers, options);
  }

  return fetchApi(url, headers, options, options.signal);
}

async function fetchWhileOnline(
  url: URL,
  headers: Headers,
  options: ApiRequestOptions,
): Promise<ApiResult> {
  const controller = new AbortController();
  const ownerSignal = options.signal;
  const abort = () => controller.abort();

  if (ownerSignal?.aborted || globalThis.navigator.onLine === false) {
    abort();
  }

  // Смена сети отзывает чтение. Владелец запроса по-прежнему может отменить его сам.
  globalThis.addEventListener("offline", abort, { once: true });
  ownerSignal?.addEventListener("abort", abort, { once: true });

  try {
    return await fetchApi(url, headers, options, controller.signal);
  } finally {
    globalThis.removeEventListener("offline", abort);
    ownerSignal?.removeEventListener("abort", abort);
  }
}

async function fetchApi(
  url: URL,
  headers: Headers,
  options: ApiRequestOptions,
  signal: AbortSignal | undefined,
): Promise<ApiResult> {
  let response: Response;

  try {
    response = await fetch(url, {
      method: options.method,
      headers,
      credentials: "include",
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (cause: unknown) {
    if (options.signal?.aborted) {
      return { kind: "aborted" };
    }

    return { kind: "network-error", cause };
  }

  return readApiResponse(response, options);
}

function resolveApiUrl(path: string): URL | null {
  const configuredBase: unknown = import.meta.env.VITE_API_BASE_URL;
  const base =
    configuredBase === undefined ? DEFAULT_API_BASE_URL : configuredBase;

  if (typeof base !== "string" || !path.startsWith("/api/")) {
    return null;
  }

  try {
    const baseUrl = new URL(base, import.meta.url);

    // Начальный / убирается, чтобы сохранить префикс пути настроенного base URL.
    return new URL(path.slice(1), baseUrl);
  } catch {
    return null;
  }
}

async function readApiResponse(
  response: Response,
  options: Pick<ApiRequestOptions, "signal">,
): Promise<ApiResult> {
  const metadata = {
    status: response.status,
    retryAfter: response.headers.get("Retry-After"),
  };

  if (response.status === HTTP_NO_CONTENT) {
    return { kind: "no-content", ...metadata };
  }

  // HTTP-статус и форму body оценивает предметный API, включая ответы 401/403.
  try {
    const body: unknown = await response.json();

    return { kind: "http", ...metadata, body };
  } catch (cause: unknown) {
    if (options.signal?.aborted) {
      return { kind: "aborted" };
    }

    if (cause instanceof SyntaxError) {
      return { kind: "invalid-json", ...metadata };
    }

    return { kind: "response-read-error", ...metadata, cause };
  }
}
