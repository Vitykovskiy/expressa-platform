import type { ApiClient } from "./client";

export type ApiRequestClient = Pick<ApiClient, "request">;

export interface ApiErrorData {
  code: string;
  details: unknown;
  message: string;
  requestId: string | null;
  retryAfterSeconds?: number | null;
  status?: number | null;
}
export type ResponseValidator<T> = (value: unknown) => value is T;
export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}
export interface ApiRequestOptions extends ApiFetchOptions {
  expectedStatus: number;
  onResponseHeaders?: (headers: Headers) => void;
}
export interface ApiClientOptions {
  baseUrl: string;
  fetcher?: typeof fetch;
}
