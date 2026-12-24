import type { AuthApi, OtpRequestMetadata } from "@/shared/api/auth.api.types";

export type SessionStatus = "unknown" | "anonymous" | "authenticated";

export interface OtpRequestState {
  expiresAt: number | null;
  cooldownUntil: number;
  delivery: OtpRequestMetadata["delivery"] | null;
  reused: boolean;
}

export interface CustomerSessionProfile {
  id: string;
  phoneE164: string;
  name: string | null;
  registered: boolean;
}

export interface SessionState {
  accessToken: string | null;
  accessTokenExpiresAt: number;
  generation: number;
  currentUser: CustomerSessionProfile | null;
  errorMessage: string | null;
  otpRequestId: number;
  otpRequests: Partial<Record<string, OtpRequestState>>;
  pendingPhone: string | null;
  restorePromise: Promise<void> | null;
  registrationPending: boolean;
  status: SessionStatus;
}

export interface SessionDependencies {
  authApi: AuthApi;
  now(): number;
}

export type ProtectedReadLiveness = () => boolean;
