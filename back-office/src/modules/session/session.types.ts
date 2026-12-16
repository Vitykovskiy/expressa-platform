export interface EmployeeMembership {
  readonly role: "barista" | "administrator";
  readonly accessEnabled: boolean;
}

export interface SessionIdentity {
  readonly id: string;
  readonly name: string | null;
  readonly context: "customer" | "staff";
  readonly employee: EmployeeMembership | null;
}

export interface StaffSession {
  readonly identity: {
    readonly id: string;
    readonly name: string | null;
    readonly employee: Pick<EmployeeMembership, "role">;
  };
  readonly accessToken: string;
  readonly accessTokenExpiresAt: number;
}

export type SessionState =
  | { readonly kind: "anonymous" }
  | { readonly kind: "pending" }
  | { readonly kind: "staff"; readonly session: StaffSession }
  | { readonly kind: "denied" }
  | { readonly kind: "uncertain" };

export type SessionOutcome =
  | { readonly kind: "staff" }
  | { readonly kind: "denied" }
  | { readonly kind: "anonymous" }
  | { readonly kind: "invalid-code" }
  | { readonly kind: "expired-code" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "uncertain" }
  | { readonly kind: "cancelled" };

export interface LogoutPushProof {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
}

export type LogoutProofSupplier = (
  signal: AbortSignal,
) => Promise<LogoutPushProof | null>;
