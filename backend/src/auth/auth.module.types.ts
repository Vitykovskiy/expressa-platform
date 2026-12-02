import type { DeliveryEnvironment } from "../platform/config/environment.types";

export type AuthModuleConfiguration = {
  allowedOrigins: readonly string[];
  bootstrapAdminPhone: string | undefined;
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
