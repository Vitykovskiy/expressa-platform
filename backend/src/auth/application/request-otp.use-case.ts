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
  OtpDelivery,
  OtpIntent,
  RequestOtpResult,
} from "./request-otp.use-case.types";

export class OtpDeliveryUnavailableError extends Error {
  constructor() {
    super("OTP delivery is unavailable.");
  }
}

export class RequestOtpUseCase {
  constructor(
    private readonly repository: Pick<
      AuthRepository,
      | "recordRejectedOtpRequest"
      | "reserveOtpChallenge"
      | "confirmOtpDelivery"
      | "invalidateOtpChallenge"
    >,
    private readonly codeGenerator: OtpCodeGenerator,
    private readonly crypto: AuthCrypto,
    private readonly smsSender: SmsSender,
    private readonly clock: Clock,
    private readonly diagnostics: OtpDeliveryDiagnostics,
  ) {}

  async execute(
    phone: string,
    sourceId: string,
    intent?: OtpIntent,
  ): Promise<RequestOtpResult> {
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
      intent,
    );

    if (reservation.status === "rate_limited") {
      throw new OtpRateLimitedError(reservation.retryAfterSeconds);
    }

    if (reservation.status === "active") {
      return this.describeCode(
        reservation.expiresAt,
        reservation.retryAt,
        reservation.delivery,
        true,
      );
    }

    // После долгого COMMIT просроченный код не отправляем и не отменяем принятую запись.
    if (expiresAt <= this.clock.now()) {
      throw new OtpDeliveryUnavailableError();
    }

    const failure = await this.send(phoneE164, code);

    const delivery = await this.completeDelivery(challengeId, failure);

    if (intent !== undefined) {
      return this.describeCode(expiresAt, reservation.retryAt, delivery, false);
    }

    if (failure !== null) {
      throw new OtpDeliveryUnavailableError();
    }

    return {
      retryAfterSeconds: otpResendIntervalMs / 1_000,
      expiresInSeconds: otpLifetimeMs / 1_000,
    };
  }

  private describeCode(
    expiresAt: Date,
    retryAt: Date,
    delivery: OtpDelivery,
    reused: boolean,
  ): RequestOtpResult {
    const now = this.clock.now().getTime();
    const expiresInSeconds = Math.ceil((expiresAt.getTime() - now) / 1_000);

    if (expiresInSeconds <= 0) {
      throw new OtpDeliveryUnavailableError();
    }

    return {
      expiresInSeconds,
      retryAfterSeconds: Math.max(
        0,
        Math.ceil((retryAt.getTime() - now) / 1_000),
      ),
      delivery,
      reused,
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
  ): Promise<OtpDelivery> {
    if (failure === null) {
      const delivery = this.smsSender.testMode ? "test" : "sent";
      let active: boolean;

      try {
        active = await this.repository.confirmOtpDelivery(
          challengeId,
          delivery,
        );
      } catch {
        this.diagnostics.confirmationFailed();

        return "unconfirmed";
      }

      if (!active) {
        throw new OtpDeliveryUnavailableError();
      }

      return delivery;
    }

    this.diagnostics.deliveryFailed(failure);

    if (failure !== "rejected") {
      // Провайдер мог принять отправку. Код остаётся доступным для проверки.
      return "unconfirmed";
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
