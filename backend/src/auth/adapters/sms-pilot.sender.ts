import {
  SmsDeliveryError,
  type SmsRecipientPolicy,
  type SmsSender,
} from "../application/sms-sender.types";
import { otpLifetimeMs } from "../domain/otp-policy.constants";
import type { RussianPhone } from "../domain/phone.types";
import {
  smsPilotEndpoint,
  smsPilotSender,
  smsPilotTimeoutMs,
} from "./sms-pilot.sender.constants";

export class SmsPilotSender implements SmsSender {
  constructor(
    private readonly apiKey: string,
    private readonly recipientPolicy: SmsRecipientPolicy | undefined,
    private readonly fetchImplementation: typeof fetch = fetch,
  ) {}

  canSendTo(phone: RussianPhone): boolean | Promise<boolean> {
    return this.recipientPolicy?.canSendTo(phone) ?? true;
  }

  concealsOutcomeFor(phone: RussianPhone): boolean {
    return this.recipientPolicy?.concealsOutcomeFor?.(phone) ?? false;
  }

  async send(phone: RussianPhone, code: string): Promise<void> {
    if (!(await this.canSendTo(phone))) {
      throw new SmsDeliveryError("rejected");
    }

    const recipient = phone.slice(1);
    const signal = AbortSignal.timeout(smsPilotTimeoutMs);

    try {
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

  return typeof code === "string"
    ? /^[1-9]\d*$/.test(code)
    : typeof code === "number" && Number.isSafeInteger(code) && code > 0;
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
