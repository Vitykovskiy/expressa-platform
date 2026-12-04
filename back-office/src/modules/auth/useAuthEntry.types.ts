export type AuthStep =
  "phone" | "otp" | "invalid-code" | "expired" | "exhausted" | "uncertain";

export interface LocallyIssuedCode {
  rejectedAttempts: number;
  readonly retryDeadline: number | undefined;
}
