import {
  apiContractErrorCode,
  apiErrorContractErrorMessage,
  apiResponseContractErrorMessage,
  apiStatusContractErrorMessage,
  apiUuidPattern,
  defaultApiVersionPath,
  jsonContentTypeHeader,
  jsonContentTypeValue,
  networkErrorCode,
  networkErrorMessage,
  noContentStatus,
  protocolRelativeApiBaseUrlMessage,
  sameOriginApiBaseUrl,
} from "./client.constants";
import type {
  ApiClientOptions,
  ApiErrorData,
  ApiFetchOptions,
  ApiRequestOptions,
  ResponseValidator,
} from "./client.types";

export { apiClientKey } from "./client.constants";

export class ApiError extends Error implements ApiErrorData {
  readonly code: string;
  readonly details: unknown;
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;
  readonly status: number | null;

  constructor({
    code,
    details,
    message,
    requestId,
    retryAfterSeconds = null,
    status = null,
  }: ApiErrorData) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
    this.status = status;
  }
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly fetcher: typeof fetch;

  constructor({ baseUrl, fetcher = fetch }: ApiClientOptions) {
    this.baseUrl = baseUrl;
    this.fetcher = fetcher.bind(globalThis);
  }

  async request<T>(
    path: string,
    validate: ResponseValidator<T>,
    options: ApiRequestOptions,
  ): Promise<T> {
    const { expectedStatus, onResponseHeaders, ...requestOptions } = options;
    const response = await this.fetchResponse(path, requestOptions);
    const payload =
      response.status === noContentStatus
        ? undefined
        : await this.readPayload(response);

    if (!response.ok) {
      throw this.createApiError(payload, response);
    }

    if (response.status !== expectedStatus) {
      throw new ApiError({
        code: apiContractErrorCode,
        details: payload,
        message: apiStatusContractErrorMessage,
        requestId: response.headers.get("x-request-id"),
        status: response.status,
      });
    }

    if (!validate(payload)) {
      throw new ApiError({
        code: apiContractErrorCode,
        details: payload,
        message: apiResponseContractErrorMessage,
        requestId: response.headers.get("x-request-id"),
        status: response.status,
      });
    }

    onResponseHeaders?.(response.headers);

    return payload;
  }

  private async fetchResponse(
    path: string,
    options: ApiFetchOptions,
  ): Promise<Response> {
    try {
      return await this.fetcher(
        this.createUrl(path),
        this.createRequest(options),
      );
    } catch (error) {
      throw new ApiError({
        code: networkErrorCode,
        details: error,
        message: networkErrorMessage,
        requestId: null,
        status: null,
      });
    }
  }

  private createRequest({
    body,
    headers,
    ...options
  }: ApiFetchOptions): RequestInit {
    if (body === undefined) {
      return { ...options, headers };
    }

    return {
      ...options,
      body: JSON.stringify(body),
      headers: {
        [jsonContentTypeHeader]: jsonContentTypeValue,
        ...Object.fromEntries(new Headers(headers)),
      },
    };
  }

  private createUrl(path: string): string {
    const normalizedPath = path.replace(/^\/+/, "");

    if (this.baseUrl === "/") {
      const url = new URL(normalizedPath, sameOriginApiBaseUrl);

      return `${url.pathname}${url.search}${url.hash}`;
    }

    return new URL(normalizedPath, `${this.baseUrl}/`).toString();
  }

  private async readPayload(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  private createApiError(payload: unknown, response: Response): ApiError {
    const { status } = response;
    const retryAfterSeconds = parseRetryAfter(
      response.headers.get("retry-after"),
    );
    const requestId = response.headers.get("x-request-id");

    if (isApiErrorData(payload)) {
      return new ApiError({ ...payload, retryAfterSeconds, status });
    }

    return new ApiError({
      code: apiContractErrorCode,
      details: payload,
      message: apiErrorContractErrorMessage,
      requestId,
      status,
    });
  }
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) {
    return null;
  }

  const seconds = Number(value);

  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}

function isApiErrorData(value: unknown): value is ApiErrorData {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.code === "string" &&
    typeof value.message === "string" &&
    "details" in value &&
    (typeof value.requestId === "string" || value.requestId === null)
  );
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isEmptyResponse(value: unknown): value is undefined {
  return value === undefined;
}

export function isArrayOf<T>(
  value: unknown,
  predicate: (item: unknown) => item is T,
): value is T[] {
  return Array.isArray(value) && value.every(predicate);
}

export function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

export function isNonNegativeInt32(value: unknown): value is number {
  return isInteger(value) && value >= 0 && value <= 2_147_483_647;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && apiUuidPattern.test(value);
}

export function bearerHeaders(accessToken: string): Record<string, string> {
  return { authorization: `Bearer ${accessToken}` };
}

export function createApiClient(
  apiBaseUrl: string,
  fetcher?: typeof fetch,
): ApiClient {
  if (apiBaseUrl.startsWith("//")) {
    throw new Error(protocolRelativeApiBaseUrlMessage);
  }

  if (apiBaseUrl === "/") {
    return new ApiClient({ baseUrl: "/", fetcher });
  }

  const normalizedBaseUrl = apiBaseUrl.replace(/\/+$/, "");

  return new ApiClient({
    baseUrl: `${normalizedBaseUrl}${defaultApiVersionPath}`,
    fetcher,
  });
}
