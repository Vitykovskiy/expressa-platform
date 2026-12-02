import type { AuthRepository } from "./application/auth-repository.types";
import type { OtpCodeGenerator } from "./application/otp-code-generator.types";
import type { AuthCrypto } from "./application/auth-crypto.types";
import type { SmsSender } from "./application/sms-sender.types";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Pool } from "pg";
import { DatabaseModule } from "../platform/database/database.module";
import { DatabaseService } from "../platform/database/database.service";
import { getCorsOrigins } from "../platform/config/environment";
import {
  smsPilotEmulatorApiKey,
  smsPilotProvider,
} from "../platform/config/environment.constants";
import {
  accessTokenAudience,
  accessTokenIssuer,
  accessTokenLifetimeMs,
} from "./application/verify-otp.use-case.constants";
import { authCryptoPort } from "./application/auth-crypto.constants";
import { clockPort } from "./application/clock.constants";
import { GetCurrentUserUseCase } from "./application/get-current-user.use-case";
import { CompleteCustomerRegistrationUseCase } from "./application/complete-customer-registration.use-case";
import type { CustomerRegistrationRepository } from "./application/customer-registration.repository.types";
import type { Clock } from "./application/clock.types";
import { PostgresCustomerRegistrationRepository } from "./adapters/postgres-customer-registration.repository";
import { LogoutUseCase } from "./application/logout.use-case";
import { RefreshSessionUseCase } from "./application/refresh-session.use-case";
import { RequestOtpUseCase } from "./application/request-otp.use-case";
import { VerifyOtpUseCase } from "./application/verify-otp.use-case";
import { DevelopmentOtpAdapter } from "./adapters/development-otp.adapter";
import { NodeAuthCryptoAdapter } from "./adapters/node-auth-crypto.adapter";
import { PostgresAuthRepository } from "./adapters/postgres-auth.repository";
import { SecureOtpCodeGenerator } from "./adapters/secure-otp-code.generator";
import { SmsPilotSender } from "./adapters/sms-pilot.sender";
import { SmsRuSmsSender } from "./adapters/sms-ru-sms.sender";
import { StagingOtpAdapter } from "./adapters/staging-otp.adapter";
import { SystemClockAdapter } from "./adapters/system-clock.adapter";
import {
  authRepositoryPort,
  customerRegistrationRepositoryPort,
  originGuardConfigurationToken,
  otpCodeGeneratorPort,
  sessionGuardConfigurationToken,
  smsSenderPort,
} from "./auth.constants";
import type { AuthModuleConfiguration } from "./auth.module.types";
import { AuthController } from "./transport/auth.controller";
import { MeController } from "./transport/me.controller";
import { OriginGuard } from "./transport/origin.guard";
import { RolesGuard } from "./transport/roles.guard";
import { SessionGuard } from "./transport/session.guard";

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, MeController],
  providers: [
    {
      provide: customerRegistrationRepositoryPort,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) =>
        new PostgresCustomerRegistrationRepository(
          () => database.connectionPool,
        ),
    },
    {
      provide: CompleteCustomerRegistrationUseCase,
      inject: [
        GetCurrentUserUseCase,
        customerRegistrationRepositoryPort,
        clockPort,
      ],
      useFactory: (
        identities: GetCurrentUserUseCase,
        repository: CustomerRegistrationRepository,
        clock: Clock,
      ) =>
        new CompleteCustomerRegistrationUseCase(identities, repository, clock),
    },
    {
      provide: authRepositoryPort,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) =>
        new PostgresAuthRepository(createPoolProxy(database)),
    },
    {
      provide: authCryptoPort,
      inject: [ConfigService],
      useFactory: (configuration: ConfigService) => {
        const auth = getAuthConfiguration(configuration);

        return new NodeAuthCryptoAdapter({
          jwtSecret: auth.jwtSecret,
          otpPepper: auth.otpPepper,
        });
      },
    },
    { provide: clockPort, useFactory: () => new SystemClockAdapter() },
    {
      provide: otpCodeGeneratorPort,
      inject: [ConfigService],
      useFactory: (configuration: ConfigService) =>
        createOtpCodeGenerator(getAuthConfiguration(configuration)),
    },
    {
      provide: smsSenderPort,
      inject: [ConfigService],
      useFactory: (configuration: ConfigService) =>
        createSmsSender(getAuthConfiguration(configuration)),
    },
    {
      provide: RequestOtpUseCase,
      inject: [
        authRepositoryPort,
        otpCodeGeneratorPort,
        authCryptoPort,
        smsSenderPort,
        clockPort,
      ],
      useFactory: (
        repository: AuthRepository,
        codeGenerator: OtpCodeGenerator,
        crypto: AuthCrypto,
        smsSender: SmsSender,
        clock: Clock,
      ) =>
        new RequestOtpUseCase(
          repository,
          codeGenerator,
          crypto,
          smsSender,
          clock,
        ),
    },
    {
      provide: VerifyOtpUseCase,
      inject: [authRepositoryPort, authCryptoPort, clockPort],
      useFactory: (
        repository: AuthRepository,
        crypto: AuthCrypto,
        clock: Clock,
      ) => new VerifyOtpUseCase(repository, crypto, clock),
    },
    {
      provide: RefreshSessionUseCase,
      inject: [authRepositoryPort, authCryptoPort, clockPort],
      useFactory: (
        repository: AuthRepository,
        crypto: AuthCrypto,
        clock: Clock,
      ) =>
        new RefreshSessionUseCase(repository, crypto, clock, {
          accessTokenAudience,
          accessTokenIssuer,
          accessTokenTtlMs: accessTokenLifetimeMs,
        }),
    },
    {
      provide: LogoutUseCase,
      inject: [authRepositoryPort, authCryptoPort, clockPort],
      useFactory: (
        repository: AuthRepository,
        crypto: AuthCrypto,
        clock: Clock,
      ) => new LogoutUseCase(repository, crypto, clock),
    },
    {
      provide: GetCurrentUserUseCase,
      inject: [authRepositoryPort, authCryptoPort, clockPort],
      useFactory: (
        repository: AuthRepository,
        crypto: AuthCrypto,
        clock: Clock,
      ) =>
        new GetCurrentUserUseCase(repository, crypto, clock, {
          accessTokenAudience,
          accessTokenIssuer,
        }),
    },
    {
      provide: originGuardConfigurationToken,
      inject: [ConfigService],
      useFactory: (configuration: ConfigService) => ({
        allowedOrigins: getAuthConfiguration(configuration).allowedOrigins,
      }),
    },
    {
      provide: sessionGuardConfigurationToken,
      useFactory: () => ({ accessTokenAudience, accessTokenIssuer }),
    },
    OriginGuard,
    SessionGuard,
    RolesGuard,
  ],
  exports: [
    authRepositoryPort,
    authCryptoPort,
    clockPort,
    sessionGuardConfigurationToken,
    SessionGuard,
    RolesGuard,
  ],
})
export class AuthModule {}

function createOtpCodeGenerator(configuration: AuthModuleConfiguration) {
  if (
    configuration.smsProvider === smsPilotProvider &&
    configuration.smsPilotApiKey !== smsPilotEmulatorApiKey
  ) {
    return new SecureOtpCodeGenerator();
  }

  if (
    configuration.environment === "local" ||
    configuration.environment === "development"
  ) {
    return new DevelopmentOtpAdapter(
      configuration.environment,
      configuration.developmentOtp,
    );
  }

  if (configuration.environment === "staging") {
    return new StagingOtpAdapter(
      configuration.environment,
      configuration.otpMode,
      configuration.stagingTestOtpCode,
      configuration.stagingTestPhoneAllowlist,
    );
  }

  return new SecureOtpCodeGenerator();
}

function createSmsSender(configuration: AuthModuleConfiguration) {
  if (configuration.smsProvider === smsPilotProvider) {
    const key = requireConfigurationValue(
      configuration.smsPilotApiKey,
      "SMS_PILOT_API_KEY",
    );

    return new SmsPilotSender(key, getSmsPilotAllowedPhones(configuration));
  }

  if (
    configuration.environment === "local" ||
    configuration.environment === "development"
  ) {
    return new DevelopmentOtpAdapter(
      configuration.environment,
      configuration.developmentOtp,
    );
  }

  if (configuration.environment === "staging") {
    return new StagingOtpAdapter(
      configuration.environment,
      configuration.otpMode,
      configuration.stagingTestOtpCode,
      configuration.stagingTestPhoneAllowlist,
    );
  }

  return new SmsRuSmsSender({
    apiId: requireConfigurationValue(configuration.smsRuApiId, "SMS_RU_API_ID"),
    from: requireConfigurationValue(configuration.smsRuSender, "SMS_RU_SENDER"),
  });
}

function getSmsPilotAllowedPhones(
  configuration: AuthModuleConfiguration,
): readonly string[] | undefined {
  if (configuration.environment === "production") {
    return undefined;
  }

  const testPhone = requireConfigurationValue(
    configuration.smsPilotTestPhone,
    "SMS_PILOT_TEST_PHONE",
  );

  if (configuration.environment === "development") {
    const adminPhone = requireConfigurationValue(
      configuration.bootstrapAdminPhone,
      "BOOTSTRAP_ADMIN_PHONE",
    );

    return [testPhone, adminPhone];
  }

  return [testPhone];
}

function getAuthConfiguration(
  configuration: ConfigService,
): AuthModuleConfiguration {
  const environment = requireConfigurationValue(
    configuration.get<string>("NODE_ENV"),
    "NODE_ENV",
  );

  if (!isDeliveryEnvironment(environment)) {
    throw new Error("Invalid environment variable: NODE_ENV");
  }

  return {
    allowedOrigins: getCorsOrigins({
      CORS_ORIGINS: configuration.get<string>("CORS_ORIGINS"),
    }),
    bootstrapAdminPhone: configuration.get<string>("BOOTSTRAP_ADMIN_PHONE"),
    developmentOtp: configuration.get<string>("AUTH_DEVELOPMENT_OTP"),
    environment,
    jwtSecret: requireConfigurationValue(
      configuration.get<string>("AUTH_ACCESS_TOKEN_SECRET"),
      "AUTH_ACCESS_TOKEN_SECRET",
    ),
    otpPepper: requireConfigurationValue(
      configuration.get<string>("AUTH_OTP_PEPPER"),
      "AUTH_OTP_PEPPER",
    ),
    otpMode: configuration.get<string>("AUTH_OTP_MODE"),
    smsPilotApiKey: configuration.get<string>("SMS_PILOT_API_KEY"),
    smsPilotTestPhone: configuration.get<string>("SMS_PILOT_TEST_PHONE"),
    smsProvider: configuration.get<string>("AUTH_SMS_PROVIDER"),
    smsRuApiId: configuration.get<string>("SMS_RU_API_ID"),
    smsRuSender: configuration.get<string>("SMS_RU_SENDER"),
    stagingTestOtpCode: configuration.get<string>("STAGING_TEST_OTP_CODE"),
    stagingTestPhoneAllowlist: configuration.get<string>(
      "STAGING_TEST_PHONE_ALLOWLIST",
    ),
  };
}

function isDeliveryEnvironment(
  value: string,
): value is AuthModuleConfiguration["environment"] {
  return (
    value === "local" ||
    value === "development" ||
    value === "staging" ||
    value === "production"
  );
}

function requireConfigurationValue(
  value: string | undefined,
  name: string,
): string {
  if (value === undefined || value.trim() === "") {
    throw new Error(`Invalid environment variable: ${name}`);
  }

  return value;
}

function createPoolProxy(database: DatabaseService): Pool {
  return new Proxy({} as Pool, {
    get: (_target, property) => {
      const value = database.connectionPool[property as keyof Pool];

      return typeof value === "function"
        ? value.bind(database.connectionPool)
        : value;
    },
  });
}
