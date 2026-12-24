export interface RequestOtpDto {
  readonly delivery: "sent" | "unconfirmed" | "test";
  readonly reused: boolean;
  readonly expiresInSeconds: number;
  readonly retryAfterSeconds: number;
}

export type OtpRequestOutcome =
  | ({ readonly kind: "active" } & RequestOtpDto)
  | { readonly kind: "rate-limited"; readonly retryAfterSeconds: number | null }
  | { readonly kind: "invalid-phone" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "uncertain" }
  | { readonly kind: "cancelled" };
