import type {
  AuthContext,
  AuthIdentity,
  OtpChallenge,
} from "../domain/auth.types";
import type { LogoutPushSubscription } from "./logout.use-case.types";
import type { RussianPhone } from "../domain/phone.types";

export type AuthUser = AuthIdentity & {
  id: string;
  phoneE164: string;
};

export type StoredOtpChallenge = OtpChallenge & {
  id: string;
  codeHash: string;
};

export type OtpReservationRateLimit = {
  status: "rate_limited";
  retryAfterSeconds?: number;
};

export type OtpChallengeReservation =
  | { status: "created"; challenge: StoredOtpChallenge }
  | OtpReservationRateLimit;

export type OtpRequest = {
  phoneE164: RussianPhone;
  sourceId: string;
  sentAt: Date;
};

export type OtpChallengeDraft = {
  challengeId: string;
  codeHash: string;
  expiresAt: Date;
};

export type AuthSession = {
  id: string;
  userId: string;
  context: AuthContext;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  rotatedAt: Date | null;
};

export type OtpAuthentication =
  | { status: "authenticated"; user: AuthUser; session: AuthSession }
  | { status: "invalid"; challenge: StoredOtpChallenge }
  | { status: "expired" }
  | { status: "unavailable"; challenge: StoredOtpChallenge | null }
  | { status: "access_denied" }
  | { status: "session_conflict" };

export type SessionWithUser = {
  session: AuthSession;
  user: AuthUser;
};

export type SessionRotation =
  | { status: "rotated"; session: AuthSession; user: AuthUser }
  | { status: "mismatch"; session: AuthSession; user: AuthUser }
  | { status: "unavailable" };

export type SessionLogout =
  { status: "revoked"; session: AuthSession } | { status: "unavailable" };

export interface AuthRepository {
  recordRejectedOtpRequest(sourceId: string, now: Date): Promise<void>;
  findOpenOtpChallenge(phoneE164: string): Promise<StoredOtpChallenge | null>;
  reserveOtpChallenge(
    phoneE164: RussianPhone,
    codeHash: string,
    expiresAt: Date,
    sentAt: Date,
    challengeId: string,
    sourceId: string,
  ): Promise<OtpChallengeReservation>;
  invalidateOtpChallenge(challengeId: string, now: Date): Promise<void>;
  verifyOtpAndCreateSessionForChallenge(
    phoneE164: string,
    challengeId: string,
    codeHash: string,
    now: Date,
    sessionId: string,
    refreshTokenHash: string,
    sessionExpiresAt: Date,
    context: AuthContext,
  ): Promise<OtpAuthentication>;
  findSessionWithUser(
    sessionId: string,
    now: Date,
  ): Promise<SessionWithUser | null>;
  rotateSession(
    sessionId: string,
    expectedRefreshTokenHash: string,
    nextRefreshTokenHash: string,
    now: Date,
  ): Promise<SessionRotation>;
  logoutSession(
    sessionId: string,
    expectedRefreshTokenHash: string,
    now: Date,
  ): Promise<SessionLogout>;
  logoutSessionWithPushSubscription(
    sessionId: string | null,
    expectedRefreshHash: string | null,
    subscription: LogoutPushSubscription,
    now: Date,
  ): Promise<SessionLogout>;
  findCurrentUser(sessionId: string, now: Date): Promise<AuthUser | null>;
}
