import type { AuthApi, CurrentUser } from "@/shared/api/auth.api.types";

export type {
  CurrentUser,
  OtpRequestMetadata,
} from "@/shared/api/auth.api.types";

export type SessionStatus = "unknown" | "anonymous" | "authenticated";

export interface OtpRequestState {
  expiresAt: number | null;
  cooldownUntil: number;
}

export interface SessionState {
  accessToken: string | null;
  generation: number;
  currentUser: CurrentUser | null;
  errorMessage: string | null;
  otpRequestId: number;
  otpRequests: Partial<Record<string, OtpRequestState>>;
  pendingPhone: string | null;
  phone: string | null;
  restorePromise: Promise<void> | null;
  registrationPending: boolean;
  status: SessionStatus;
}

export interface SessionDependencies {
  authApi: AuthApi;
  now(): number;
}

export type ProtectedReadLiveness = () => boolean;
export type ProtectedReadRecoveryStart = () => void;
