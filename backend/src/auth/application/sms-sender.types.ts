import type { RussianPhone } from "../domain/phone.types";

export type SmsDeliveryFailureKind = "timeout" | "transport" | "rejected";
export type StartSmsDelivery = (code: string) => Promise<void>;
export type SmsRecipientAccess = "direct" | "staff" | "refused";
export type SmsRecipientPolicy = (phone: RussianPhone) => SmsRecipientAccess;

export class SmsDeliveryError extends Error {
  constructor(readonly kind: SmsDeliveryFailureKind) {
    super(`SMS delivery ${kind}.`);
  }
}

export interface SmsSender {
  /** Returns false only for a locally known recipient refusal before any send. */
  canSendTo?(phone: RussianPhone): boolean | Promise<boolean>;
  /** If present for the recipient, use it only while staff admission is held. It starts submission before returning. */
  staffDeliveryFor?(phone: RussianPhone): StartSmsDelivery | undefined;
  concealsOutcomeFor?(phone: RussianPhone): boolean;
  send(phone: RussianPhone, code: string): Promise<void>;
}
