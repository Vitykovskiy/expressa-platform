import type { OtpCodeGenerator } from "../application/otp-code-generator.types";
import type { SmsSender } from "../application/sms-sender.types";
import { parseStagingOtpAllowlist } from "../../platform/config/staging-otp-allowlist";
import { otpCodePattern } from "../domain/otp-policy.constants";
import type { RussianPhone } from "../domain/phone.types";

export class StagingOtpAdapter implements OtpCodeGenerator, SmsSender {
  readonly testMode = true;
  private readonly code: string;
  private readonly allowedPhones: ReadonlySet<RussianPhone>;

  constructor(
    environment: string,
    mode: string | undefined,
    code: string | undefined,
    allowlist: string | undefined,
  ) {
    if (environment !== "staging" || mode !== "staging_test") {
      throw new Error(
        "Staging OTP adapter is unavailable in this environment.",
      );
    }

    if (code === undefined || !otpCodePattern.test(code)) {
      throw new Error("Invalid environment variable: STAGING_TEST_OTP_CODE");
    }

    this.allowedPhones = parseStagingOtpAllowlist(allowlist);

    this.code = code;
  }

  generate(): string {
    return this.code;
  }

  canSendTo(phone: RussianPhone): boolean {
    return this.allowedPhones.has(phone);
  }

  async send(phone: RussianPhone, code: string): Promise<void> {
    void code;

    if (!this.canSendTo(phone)) {
      throw new Error("Staging OTP delivery is unavailable for this phone.");
    }
  }
}
