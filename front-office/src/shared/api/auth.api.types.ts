import type { PushSubscriptionRequest } from "./push.api.types";

export type AuthApi = {
  getCurrentUser(accessToken: string): Promise<CurrentUserProfile>;
  logout(pushSubscription: LogoutPushSubscription | null): Promise<void>;
  refresh(): Promise<AccessSession>;
  requestOtp(phone: string): Promise<OtpRequestMetadata>;
  verifyOtp(phone: string, code: string): Promise<AccessSession>;
};

export type LogoutPushSubscription = PushSubscriptionRequest;

export type AccessSession = {
  accessToken: string;
  expiresInSeconds: number;
  tokenType: "Bearer";
};

type CurrentUserIdentity = {
  id: string;
  phoneE164: string;
  name: string | null;
};

export type CurrentUserProfile = CurrentUserIdentity &
  (
    | {
        context: "customer";
        customer: { registeredAt: string } | null;
        employee: null;
      }
    | {
        context: "staff";
        customer: null;
        employee: {
          role: "barista" | "administrator";
          accessEnabled: boolean;
        } | null;
      }
  );

export type OtpRequestMetadata = {
  expiresInSeconds: number;
  retryAfterSeconds: number;
};
