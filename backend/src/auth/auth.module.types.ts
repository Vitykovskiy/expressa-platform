import type { DeliveryEnvironment } from "../platform/config/environment.types";
import type { OtpCodeGenerator } from "./application/otp-code-generator.types";
import type { SmsSender } from "./application/sms-sender.types";

export type OtpAdapters = {
  codeGenerator: OtpCodeGenerator;
  smsSender: SmsSender;
};

export type AuthModuleConfiguration = {
  allowedOrigins: readonly string[];
  developmentOtp: string | undefined;
  environment: DeliveryEnvironment;
  jwtSecret: string;
  otpPepper: string;
  otpMode: string | undefined;
  smsPilotApiKey: string | undefined;
  smsPilotTestPhone: string | undefined;
  smsProvider: string | undefined;
  smsRuApiId: string | undefined;
  smsRuSender: string | undefined;
  stagingTestOtpCode: string | undefined;
  stagingTestPhoneAllowlist: string | undefined;
};
