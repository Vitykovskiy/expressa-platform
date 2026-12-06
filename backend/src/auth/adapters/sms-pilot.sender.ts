import {
  SmsDeliveryError,
  type SmsRecipientAccess,
  type SmsRecipientPolicy,
  type SmsSender,
  type StartSmsDelivery,
} from "../application/sms-sender.types";
import { otpLifetimeMs } from "../domain/otp-policy.constants";
import type { RussianPhone } from "../domain/phone.types";
import {
  smsPilotEndpoint,
  smsPilotSendRejectionCodes,
  smsPilotSender,
  smsPilotTimeoutMs,
} from "./sms-pilot.sender.constants";

export class SmsPilotSender implements SmsSender {
  constructor(
    private readonly apiKey: string,
    private readonly recipientPolicy: SmsRecipientPolicy | undefined,
    private readonly fetchImplementation: typeof fetch = fetch,
  ) {}

  canSendTo(phone: RussianPhone): boolean {
    return this.getRecipientAccess(phone) === "direct";
  }

  staffDeliveryFor(phone: RussianPhone): StartSmsDelivery | undefined {
    if (this.getRecipientAccess(phone) !== "staff") {
      return undefined;
    }

    return (code) => this.submit(phone, code);
  }

  concealsOutcomeFor(phone: RussianPhone): boolean {
    return this.getRecipientAccess(phone) === "staff";
  }

  async send(phone: RussianPhone, code: string): Promise<void> {
    if (!this.canSendTo(phone)) {
      throw new SmsDeliveryError("rejected");
    }

    await this.submit(phone, code);
  }

  private getRecipientAccess(phone: RussianPhone): SmsRecipientAccess {
    return this.recipientPolicy?.(phone) ?? "direct";
  }

  private async submit(phone: RussianPhone, code: string): Promise<void> {
    const recipient = phone.slice(1);
    const signal = AbortSignal.timeout(smsPilotTimeoutMs);

    try {
      // Запускаем запрос до первого await, пока действует допуск сотрудника.
      const response = await this.fetchImplementation(smsPilotEndpoint, {
        method: "POST",
        body: new URLSearchParams({
          apikey: this.apiKey,
          format: "json",
          from: smsPilotSender,
          send: `Код подтверждения: ${code}`,
          to: recipient,
          ttl: String(otpLifetimeMs / 60_000),
        }),
        redirect: "error",
        signal,
      });

      if (response.status >= 500) {
        throw new SmsDeliveryError("transport");
      }

      const body: unknown = await response.json();

      if (isRejectedSmsPilotResponse(body)) {
        throw new SmsDeliveryError("rejected");
      }

      if (!response.ok || !isAcceptedSmsPilotResponse(body, recipient)) {
        throw new SmsDeliveryError("transport");
      }
    } catch (error) {
      if (error instanceof SmsDeliveryError) {
        throw error;
      }

      if (signal.aborted) {
        throw new SmsDeliveryError("timeout");
      }

      throw new SmsDeliveryError("transport");
    }
  }
}

function isRejectedSmsPilotResponse(body: unknown): boolean {
  if (!isRecord(body) || !isRecord(body.error)) {
    return false;
  }

  if ("send" in body || "server_packet_id" in body || "server_id" in body) {
    return false;
  }

  const { code, description } = body.error;

  if (typeof description !== "string" || description.trim() === "") {
    return false;
  }

  if (typeof code === "number") {
    return smsPilotSendRejectionCodes.has(code);
  }

  return (
    typeof code === "string" &&
    /^[1-9]\d{0,2}$/.test(code) &&
    smsPilotSendRejectionCodes.has(Number(code))
  );
}

function isAcceptedSmsPilotResponse(body: unknown, recipient: string): boolean {
  if (
    !isRecord(body) ||
    body.error !== undefined ||
    !Array.isArray(body.send) ||
    body.send.length !== 1
  ) {
    return false;
  }

  const message: unknown = body.send[0];

  return (
    isRecord(message) &&
    message.phone === recipient &&
    message.error === undefined &&
    typeof message.server_id === "string" &&
    /^[1-9]\d*$/.test(message.server_id) &&
    message.status === "0"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
