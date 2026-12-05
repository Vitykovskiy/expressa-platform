import type { AuthCrypto } from "./auth-crypto.types";
import type {
  AuthRepository,
  OtpDeliveryCompletion,
  OtpRecipient,
  OtpRequest,
  PreparedOtpDelivery,
} from "./auth-repository.types";
import type { Clock } from "./clock.types";
import type { OtpCodeGenerator } from "./otp-code-generator.types";
import {
  SmsDeliveryError,
  type SmsDeliveryFailureKind,
  type SmsSender,
  type StartSmsDelivery,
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
    const recipient = { phoneE164, sourceId };
    const startStaffDelivery = this.smsSender.staffDeliveryFor?.(phoneE164);

    if (startStaffDelivery !== undefined) {
      await this.requestStaffDelivery(recipient, startStaffDelivery);

      return;
    }

    const request = { ...recipient, sentAt: this.clock.now() };

    if ((await this.smsSender.canSendTo?.(phoneE164)) === false) {
      await this.repository.recordRejectedOtpRequest(sourceId, request.sentAt);
      this.rejectRecipient();
    }

    const delivery = this.prepareDelivery(request, (code) =>
      this.smsSender.send(phoneE164, code),
    );
    const reservation = await this.repository.reserveOtpChallenge(
      phoneE164,
      delivery.codeHash,
      delivery.expiresAt,
      request.sentAt,
      delivery.challengeId,
      sourceId,
    );

    if (reservation.status === "rate_limited") {
      throw new OtpRateLimitedError(reservation.retryAfterSeconds);
    }

    await this.completeDelivery(delivery.challengeId, delivery.start());
  }

  private async requestStaffDelivery(
    recipient: OtpRecipient,
    startDelivery: StartSmsDelivery,
  ): Promise<void> {
    const dispatch = await this.repository.reserveStaffOtpAndStart(
      recipient,
      (sentAt) => this.prepareDelivery({ ...recipient, sentAt }, startDelivery),
    );

    if (dispatch.membershipUnlockFailed) {
      this.diagnostics.membershipUnlockFailed();
    }

    if (dispatch.status === "recipient_refused") {
      this.rejectRecipient();
    }

    if (
      dispatch.status === "admission_lost" ||
      dispatch.status === "reservation_expired"
    ) {
      throw new OtpDeliveryUnavailableError();
    }

    if (dispatch.status === "rate_limited") {
      throw new OtpRateLimitedError(dispatch.retryAfterSeconds);
    }

    await this.completeDelivery(dispatch.challengeId, dispatch.delivery);
  }

  private rejectRecipient(): never {
    this.diagnostics.recipientRefused();

    throw new OtpDeliveryUnavailableError();
  }

  private prepareDelivery(
    request: OtpRequest,
    startDelivery: StartSmsDelivery,
  ): PreparedOtpDelivery {
    const challengeId = this.crypto.generateOtpChallengeId();
    const code = this.codeGenerator.generate();
    const expiresAt = new Date(request.sentAt.getTime() + otpLifetimeMs);
    const codeHash = this.crypto.createOtpHash(
      challengeId,
      request.phoneE164,
      code,
    );

    return {
      challengeId,
      codeHash,
      expiresAt,
      start: () => ({ outcome: this.send(startDelivery, code) }),
    };
  }

  private async send(
    startDelivery: StartSmsDelivery,
    code: string,
  ): Promise<SmsDeliveryFailureKind | null> {
    try {
      await startDelivery(code);
    } catch (error) {
      return error instanceof SmsDeliveryError ? error.kind : "transport";
    }

    return null;
  }

  private async completeDelivery(
    challengeId: string,
    delivery: OtpDeliveryCompletion,
  ): Promise<void> {
    const failure = await delivery.outcome;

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
