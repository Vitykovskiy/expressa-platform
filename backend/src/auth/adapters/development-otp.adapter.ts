import type { OtpCodeGenerator } from "../application/otp-code-generator.types";
import type { SmsSender } from "../application/sms-sender.types";
import { developmentEnvironments } from "../../platform/config/environment.constants";
import { otpCodePattern } from "../domain/otp-policy.constants";
import type { RussianPhone } from "../domain/phone.types";

export class DevelopmentOtpAdapter implements OtpCodeGenerator, SmsSender {
  readonly testMode = true;
  private readonly code: string;

  constructor(environment: string, code: string | undefined) {
    if (!developmentEnvironments.some((value) => value === environment)) {
      throw new Error(
        "Development OTP adapter is unavailable in this environment.",
      );
    }

    if (code === undefined || !otpCodePattern.test(code)) {
      throw new Error("Invalid environment variable: AUTH_DEVELOPMENT_OTP");
    }

    this.code = code;
  }

  generate(): string {
    return this.code;
  }

  async send(phone: RussianPhone, code: string): Promise<void> {
    void phone;
    void code;
  }
}
