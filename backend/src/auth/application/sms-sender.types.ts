import type { RussianPhone } from "../domain/phone.types";

export type SmsDeliveryFailureKind = "timeout" | "transport" | "rejected";
export type SmsRecipientPolicy = (phone: RussianPhone) => boolean;

export class SmsDeliveryError extends Error {
  constructor(readonly kind: SmsDeliveryFailureKind) {
    super(`SMS delivery ${kind}.`);
  }
}

export interface SmsSender {
  readonly testMode?: boolean;
  /** Returns false only for a locally known recipient refusal before any send. */
  canSendTo?(phone: RussianPhone): boolean | Promise<boolean>;
  send(phone: RussianPhone, code: string): Promise<void>;
}
