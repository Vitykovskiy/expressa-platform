import type { AuthCrypto } from "./auth-crypto.types";
import type { AuthRepository } from "./auth-repository.types";
import type { Clock } from "./clock.types";
import type { OtpCodeGenerator } from "./otp-code-generator.types";
import {
  SmsDeliveryError,
  type SmsDeliveryFailureKind,
  type SmsSender,
} from "./sms-sender.types";
import { OtpRateLimitedError } from "../domain/auth.errors";
import {
  otpLifetimeMs,
  otpResendIntervalMs,
} from "../domain/otp-policy.constants";
import { normalizeRussianPhone } from "../domain/phone";
import type { RussianPhone } from "../domain/phone.types";
import type {
  OtpDeliveryDiagnostics,
  RequestOtpResult,
} from "./request-otp.use-case.types";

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
    private readonly diagnostics: OtpDeliveryDiagnostics,
  ) {}

  async execute(phone: string, sourceId: string): Promise<RequestOtpResult> {
    const phoneE164 = normalizeRussianPhone(phone);
    const sentAt = this.clock.now();

    if ((await this.smsSender.canSendTo?.(phoneE164)) === false) {
      await this.repository.recordRejectedOtpRequest(sourceId, sentAt);
      this.diagnostics.recipientRefused();

      throw new OtpDeliveryUnavailableError();
    }

    const challengeId = this.crypto.generateOtpChallengeId();
    const code = this.codeGenerator.generate();
    const codeHash = this.crypto.createOtpHash(challengeId, phoneE164, code);
    const expiresAt = new Date(sentAt.getTime() + otpLifetimeMs);
    const reservation = await this.repository.reserveOtpChallenge(
      phoneE164,
      codeHash,
      expiresAt,
      sentAt,
      challengeId,
      sourceId,
    );

    if (reservation.status === "rate_limited") {
      throw new OtpRateLimitedError(reservation.retryAfterSeconds);
    }

    // После долгого COMMIT просроченный код не отправляем и не отменяем принятую запись.
    if (expiresAt <= this.clock.now()) {
      throw new OtpDeliveryUnavailableError();
    }

    const failure = await this.send(phoneE164, code);

    await this.completeDelivery(challengeId, failure);

    return {
      retryAfterSeconds: otpResendIntervalMs / 1_000,
      expiresInSeconds: otpLifetimeMs / 1_000,
    };
  }

  private async send(
    phoneE164: RussianPhone,
    code: string,
  ): Promise<SmsDeliveryFailureKind | null> {
    try {
      await this.smsSender.send(phoneE164, code);
    } catch (error) {
      return error instanceof SmsDeliveryError ? error.kind : "transport";
    }

    return null;
  }

  private async completeDelivery(
    challengeId: string,
    failure: SmsDeliveryFailureKind | null,
  ): Promise<void> {
    if (failure === null) {
      return;
    }

    this.diagnostics.deliveryFailed(failure);

    if (failure !== "rejected") {
      // Провайдер мог принять отправку. Код остаётся доступным для проверки.
      throw new OtpDeliveryUnavailableError();
    }

    try {
      await this.repository.invalidateOtpChallenge(
        challengeId,
        this.clock.now(),
      );
    } catch {
      this.diagnostics.compensationFailed();
      // При сбое отмены OTP в хранилище внешний ответ всё равно не раскрывает внутренние детали.
    }

    throw new OtpDeliveryUnavailableError();
  }
}
