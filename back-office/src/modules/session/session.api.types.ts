import type { SessionIdentity } from "./session.types";

export interface AccessTokenDto {
  readonly accessToken: string;
  readonly tokenType: "Bearer";
  readonly expiresInSeconds: number;
}

export interface CurrentUserDto {
  readonly name: string | null;
  readonly id: string;
  readonly phoneE164: string;
  readonly context: "customer" | "staff";
  readonly customer: { readonly registeredAt: string } | null;
  readonly employee: {
    readonly role: "barista" | "administrator";
    readonly accessEnabled: boolean;
  } | null;
}

export type TokenResponse =
  | {
      readonly kind: "token";
      readonly accessToken: string;
      readonly expiresInSeconds: number;
    }
  | { readonly kind: "unavailable" | "uncertain" | "cancelled" };

export type VerifySessionOutcome =
  TokenResponse | { readonly kind: "denied" | "invalid-code" | "expired-code" };

export type RefreshSessionOutcome =
  TokenResponse | { readonly kind: "anonymous" };

export type IdentityOutcome =
  | { readonly kind: "identity"; readonly identity: SessionIdentity }
  | { readonly kind: "anonymous" | "uncertain" | "cancelled" };
