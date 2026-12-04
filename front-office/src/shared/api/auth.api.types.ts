import type { PushSubscriptionRequest } from "./push.api.types";

export type AuthApi = {
  getCurrentUser(accessToken: string): Promise<CurrentUser>;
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

export type CurrentUser = {
  id: string;
  phoneE164: string;
  name: string | null;
  context: "customer" | "staff";
  customer: { registeredAt: string } | null;
  employee: {
    role: "barista" | "administrator";
    accessEnabled: boolean;
  } | null;
};

export type CurrentUserProfile = CurrentUser;

export type OtpRequestMetadata = {
  expiresInSeconds: number;
  retryAfterSeconds: number;
};
