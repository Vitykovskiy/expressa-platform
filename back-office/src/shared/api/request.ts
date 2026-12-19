import { isStaffAccessDenied } from "./http-error";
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

  if (options.signal?.aborted) {
    return { kind: "aborted" };
  }

  const source = options.accessToken;

  if (typeof source !== "function") {
    return sendRequest(url, options, source);
  }

  const token = await source();

  if (options.signal?.aborted) {
    return { kind: "aborted" };
  }

  if (token === null) {
    return { kind: "authorization-unavailable" };
  }

  const result = await sendRequest(url, options, token);

  if (options.signal?.aborted) {
    return { kind: "aborted" };
  }

  if (!isStaffAccessDenied(result)) {
    return result;
  }

  const replacement = await source(token);

  if (options.signal?.aborted) {
    return { kind: "aborted" };
  }

  if (
    options.method !== "GET" ||
    replacement === null ||
    replacement === token
  ) {
    return { kind: "authorization-unavailable" };
  }

  const retried = await sendRequest(url, options, replacement);

  if (isStaffAccessDenied(retried) && !options.signal?.aborted) {
    return { kind: "authorization-unavailable" };
  }

  return retried;
}

function sendRequest(
  url: URL,
  options: ApiRequestOptions,
  accessToken: string | undefined,
): Promise<ApiResult> {
  const headers = new Headers({
    Accept: options.responseType === "webp" ? "image/webp" : "application/json",
  });

  if (accessToken !== undefined) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  if (options.body !== undefined && !(options.body instanceof FormData)) {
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
        : {
            body:
              options.body instanceof FormData
                ? options.body
                : JSON.stringify(options.body),
          }),
      ...(signal === undefined ? {} : { signal }),
    });
  } catch {
    if (options.signal?.aborted) {
      return { kind: "aborted" };
    }

    return { kind: "network-error" };
  }

  return readApiResponse(response, options.signal, options.responseType);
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
  ownerSignal: AbortSignal | undefined,
  responseType: ApiRequestOptions["responseType"],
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
    const body: unknown =
      responseType === "webp" &&
      response.ok &&
      response.headers.get("Content-Type")?.split(";")[0] === "image/webp"
        ? await response.blob()
        : await response.json();

    return { kind: "http", ...metadata, body };
  } catch {
    if (ownerSignal?.aborted) {
      return { kind: "aborted" };
    }

    return { kind: "response-read-error", ...metadata };
  }
}
