import type { SmsDeliveryFailureKind } from "./sms-sender.types";

export type OtpDeliveryDiagnostics = {
  recipientRefused(): void;
  membershipUnlockFailed(): void;
  deliveryFailed(kind: SmsDeliveryFailureKind): void;
  compensationFailed(): void;
};

export type RequestOtpResult = {
  retryAfterSeconds: number;
  expiresInSeconds: number;
};
