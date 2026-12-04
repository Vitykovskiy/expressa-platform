import { randomUUID } from "node:crypto";
import type { AuthCrypto } from "./auth-crypto.types";
import type { AuthRepository } from "./auth-repository.types";
import type { Clock } from "./clock.types";
import type { OtpCodeGenerator } from "./otp-code-generator.types";
import { SmsDeliveryError, type SmsSender } from "./sms-sender.types";
import { Logger } from "@nestjs/common";
import { OtpRateLimitedError } from "../domain/auth.errors";
import {
  otpLifetimeMs,
  otpResendIntervalMs,
} from "../domain/otp-policy.constants";
import { normalizeRussianPhone } from "../domain/phone";
import type { RussianPhone } from "../domain/phone.types";
import type { RequestOtpResult } from "./request-otp.use-case.types";

export class OtpDeliveryUnavailableError extends Error {
  constructor() {
    super("OTP delivery is unavailable.");
  }
}

export class RequestOtpUseCase {
  constructor(
    private readonly repository: AuthRepository,
    private readonly codeGenerator: OtpCodeGenerator,
    private readonly crypto: AuthCrypto,
    private readonly smsSender: SmsSender,
    private readonly clock: Clock,
  ) {}

  async execute(phone: string, sourceId: string): Promise<RequestOtpResult> {
    const phoneE164 = normalizeRussianPhone(phone);

    try {
      await this.requestDelivery(phoneE164, sourceId);
    } catch (error) {
      if (
        !this.smsSender.concealsOutcomeFor?.(phoneE164) ||
        !(
          error instanceof OtpDeliveryUnavailableError ||
          error instanceof OtpRateLimitedError
        )
      ) {
        throw error;
      }
    }

    return {
      retryAfterSeconds: otpResendIntervalMs / 1_000,
      expiresInSeconds: otpLifetimeMs / 1_000,
    };
  }

  private async requestDelivery(
    phoneE164: RussianPhone,
    sourceId: string,
  ): Promise<void> {
    const now = this.clock.now();

    if ((await this.smsSender.canSendTo?.(phoneE164)) === false) {
      await this.repository.recordRejectedOtpRequest(sourceId, now);
      Logger.warn(
        "OTP delivery unavailable before send",
        RequestOtpUseCase.name,
      );

      throw new OtpDeliveryUnavailableError();
    }

    const challengeId = randomUUID();
    const code = this.codeGenerator.generate();
    const expiresAt = new Date(now.getTime() + otpLifetimeMs);
    const codeHash = this.crypto.createOtpHash(challengeId, phoneE164, code);
    const reservation = await this.repository.reserveOtpChallenge(
      phoneE164,
      codeHash,
      expiresAt,
      now,
      challengeId,
      sourceId,
    );

    if (reservation.status === "rate_limited") {
      throw new OtpRateLimitedError(reservation.retryAfterSeconds);
    }

    try {
      await this.smsSender.send(phoneE164, code);
    } catch (error) {
      const deliveryKind =
        error instanceof SmsDeliveryError ? error.kind : "transport";

      Logger.warn(
        `OTP delivery failed: ${deliveryKind}`,
        RequestOtpUseCase.name,
      );

      if (deliveryKind !== "rejected") {
        // Провайдер мог принять отправку. Код остаётся доступным для проверки.
        throw new OtpDeliveryUnavailableError();
      }

      try {
        await this.repository.invalidateOtpChallenge(
          challengeId,
          this.clock.now(),
        );
      } catch {
        Logger.error(
          `OTP delivery compensation failed: ${deliveryKind}`,
          RequestOtpUseCase.name,
        );
        // При сбое отмены OTP в хранилище внешний ответ всё равно не раскрывает внутренние детали.
      }

      throw new OtpDeliveryUnavailableError();
    }
  }
}
