export type AccessTokenSource = (
  rejectedToken?: string,
) => Promise<string | null>;

export interface ApiRequestOptions {
  readonly method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly body?: unknown;
  readonly responseType?: "webp";
  readonly accessToken?: string | AccessTokenSource;
  readonly signal?: AbortSignal;
}

export interface ApiResponseMetadata {
  readonly status: number;
  readonly retryAfter: string | null;
}

export type ApiResult =
  | (ApiResponseMetadata & { readonly kind: "http"; readonly body: unknown })
  | (ApiResponseMetadata & { readonly kind: "no-content" })
  | (ApiResponseMetadata & { readonly kind: "response-read-error" })
  | { readonly kind: "network-error" }
  | { readonly kind: "aborted" }
  | { readonly kind: "configuration-error" }
  | { readonly kind: "authorization-unavailable" };
