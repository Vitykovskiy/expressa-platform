import {
  SmsDeliveryError,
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
    private readonly allowedPhones: readonly string[] | undefined,
    private readonly fetchImplementation: typeof fetch = fetch,
  ) {}

  async send(phone: RussianPhone, code: string): Promise<void> {
    if (
      this.allowedPhones !== undefined &&
      !this.allowedPhones.includes(phone)
    ) {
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

      if (!response.ok) {
        throw new SmsDeliveryError("rejected");
      }

      const body: unknown = await response.json();

      if (!isAcceptedSmsPilotResponse(body, recipient)) {
        throw new SmsDeliveryError("rejected");
      }
    } catch (error) {
      if (error instanceof SmsDeliveryError) {
        throw error;
      }

      if (signal.aborted) {
        throw new SmsDeliveryError("timeout");
      }

      if (error instanceof SyntaxError) {
        throw new SmsDeliveryError("rejected");
      }

      throw new SmsDeliveryError("transport");
    }
  }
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
