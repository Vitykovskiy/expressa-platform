import {
  SmsDeliveryError,
  type SmsSender,
} from "../application/sms-sender.types";
import { otpLifetimeMs } from "../domain/otp-policy.constants";
import type { RussianPhone } from "../domain/phone.types";
import {
  smsRuAcceptedStatusCode,
  smsRuEndpoint,
  smsRuSendRejectionCodes,
  smsRuTimeoutMs,
} from "./sms-ru-sms.sender.constants";
import type { SmsRuConfiguration } from "./sms-ru-sms.sender.types";

export class SmsRuSmsSender implements SmsSender {
  constructor(
    private readonly configuration: SmsRuConfiguration,
    private readonly fetchImplementation: typeof fetch = fetch,
  ) {}

  async send(phone: RussianPhone, code: string): Promise<void> {
    const recipient = phone.slice(1);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), smsRuTimeoutMs);

    try {
      const response = await this.fetchImplementation(smsRuEndpoint, {
        body: new URLSearchParams({
          api_id: this.configuration.apiId,
          from: this.configuration.from,
          json: "1",
          msg: `Код подтверждения Expressa: ${code}`,
          to: recipient,
          ttl: String(otpLifetimeMs / 60_000),
        }),
        headers: { "content-type": "application/x-www-form-urlencoded" },
        method: "POST",
        signal: controller.signal,
      });

      if (response.status >= 500) {
        throw new SmsDeliveryError("transport");
      }

      const body: unknown = await response.json();
      const failure = getSmsRuDeliveryFailure(body, recipient);

      if (failure !== null) {
        throw new SmsDeliveryError(failure);
      }

      if (!response.ok) {
        throw new SmsDeliveryError("transport");
      }
    } catch (error) {
      if (error instanceof SmsDeliveryError) {
        throw error;
      }

      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        throw new SmsDeliveryError("timeout");
      }

      throw new SmsDeliveryError("transport");
    } finally {
      clearTimeout(timeout);
    }
  }
}

function getSmsRuDeliveryFailure(
  body: unknown,
  recipient: string,
): "rejected" | "transport" | null {
  if (!isRecord(body)) {
    return "transport";
  }

  if (body.sms === undefined && isSmsRuSendRejection(body)) {
    return "rejected";
  }

  if (
    body.status !== "OK" ||
    body.status_code !== smsRuAcceptedStatusCode ||
    !isRecord(body.sms)
  ) {
    return "transport";
  }

  const message = body.sms[recipient];

  if (!isRecord(message)) {
    return "transport";
  }

  if (isSmsRuSendRejection(message)) {
    return "rejected";
  }

  if (
    message.status === "OK" &&
    message.status_code === smsRuAcceptedStatusCode &&
    typeof message.sms_id === "string" &&
    message.sms_id !== ""
  ) {
    return null;
  }

  return "transport";
}

function isSmsRuSendRejection(value: Record<string, unknown>): boolean {
  return (
    value.status === "ERROR" &&
    value.sms_id === undefined &&
    typeof value.status_code === "number" &&
    smsRuSendRejectionCodes.has(value.status_code)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
