import {
  apiContractErrorCode,
  apiErrorContractErrorMessage,
  apiResponseContractErrorMessage,
  apiStatusContractErrorMessage,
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
  ApiRequestOptions,
  ResponseValidator,
} from "./client.types";

export type {
  ApiClientOptions,
  ApiErrorData,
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
    options: ApiRequestOptions = {},
  ): Promise<T> {
    const { expectedStatus, onResponseHeaders, ...requestOptions } = options;
    const response = await this.fetchResponse(path, requestOptions);
    const payload =
      response.status === noContentStatus
        ? undefined
        : await this.readPayload(response);

    if (!response.ok) {
      throw this.createApiError(payload, response, response.status);
    }

    if (!matchesExpectedStatus(response.status, expectedStatus)) {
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
    options: ApiRequestOptions,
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
  }: ApiRequestOptions): RequestInit {
    if (body === undefined) {
      return { ...options, headers };
    }

    return {
      ...options,
      body: JSON.stringify(body),
      headers: {
        [jsonContentTypeHeader]: jsonContentTypeValue,
        ...headers,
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

  private createApiError(
    payload: unknown,
    response: Response,
    status: number,
  ): ApiError {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matchesExpectedStatus(
  status: number,
  expected: ApiRequestOptions["expectedStatus"],
): boolean {
  if (expected === undefined) {
    return true;
  }

  return typeof expected === "number"
    ? status === expected
    : expected.includes(status);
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

  return new ApiClient({ baseUrl: `${normalizedBaseUrl}/api/v2`, fetcher });
}
