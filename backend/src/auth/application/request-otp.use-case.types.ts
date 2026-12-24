import type { SmsDeliveryFailureKind } from "./sms-sender.types";

export type OtpIntent = "continue" | "resend";
export type OtpDelivery = "sent" | "test" | "unconfirmed";

export type OtpDeliveryDiagnostics = {
  recipientRefused(): void;
  deliveryFailed(kind: SmsDeliveryFailureKind): void;
  compensationFailed(): void;
  confirmationFailed(): void;
};

export type RequestOtpResult = {
  retryAfterSeconds: number;
  expiresInSeconds: number;
  reused?: boolean;
  delivery?: OtpDelivery;
};
