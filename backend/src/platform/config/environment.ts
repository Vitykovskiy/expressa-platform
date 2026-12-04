import { otpCodePattern } from "../../auth/domain/otp-policy.constants";
import {
  bootstrapAdminSlots,
  deliveryEnvironments,
  developmentEnvironments,
  localEnvironment,
  phonePattern,
  smsPilotEmulatorApiKey,
  smsPilotProvider,
} from "./environment.constants";
import type {
  BootstrapAdministrator,
  DeliveryEnvironment,
} from "./environment.types";

function requireEnvironmentVariable(
  environment: NodeJS.ProcessEnv,
  name: string,
  pattern?: RegExp,
): string {
  const value = environment[name];

  if (
    value === undefined ||
    value.trim() === "" ||
    pattern?.test(value) === false
  ) {
    throw new Error(`Invalid environment variable: ${name}`);
  }

  return value;
}

function isDeliveryEnvironment(value: string): value is DeliveryEnvironment {
  return deliveryEnvironments.some((environment) => environment === value);
}

function validatePort(value: string): void {
  const port = Number(value);

  if (!/^\d+$/.test(value) || !(port >= 1 && port <= 65_535)) {
    throw new Error("Invalid environment variable: PORT");
  }
}

function validateDatabaseUrl(value: string): void {
  try {
    const url = new URL(value);

    if (
      (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
      url.hostname === ""
    ) {
      throw new Error();
    }
  } catch {
    throw new Error("Invalid environment variable: DATABASE_URL");
  }
}

export function validateEnvironment(
  environment: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
  const nodeEnvironment = requireEnvironmentVariable(environment, "NODE_ENV");

  if (!isDeliveryEnvironment(nodeEnvironment)) {
    throw new Error("Invalid environment variable: NODE_ENV");
  }

  validatePort(requireEnvironmentVariable(environment, "PORT"));
  validateDatabaseUrl(requireEnvironmentVariable(environment, "DATABASE_URL"));
  requireEnvironmentVariable(environment, "AUTH_ACCESS_TOKEN_SECRET");
  requireEnvironmentVariable(environment, "AUTH_OTP_PEPPER");
  validateVapidConfiguration(environment);
  getCorsOrigins(environment);
  validateEnvironmentSpecificVariables(environment, nodeEnvironment);

  return environment;
}

export function validatePersistentDeliveryEnvironment(
  environment: NodeJS.ProcessEnv,
): void {
  validateEnvironment(environment);
  if (
    environment.NODE_ENV !== "development" &&
    environment.NODE_ENV !== "staging"
  ) {
    throw new Error("Expected development or staging");
  }

  const administrators = getBootstrapAdministrators(environment);

  if (administrators.length !== bootstrapAdminSlots.length) {
    throw new Error("Persistent delivery requires both named administrators");
  }

  if (environment.NODE_ENV === "staging") {
    const allowed = new Set(
      environment.STAGING_TEST_PHONE_ALLOWLIST?.split(","),
    );

    if (administrators.some(({ phone }) => !allowed.has(phone))) {
      throw new Error(
        "Staging access policy must admit both bootstrap administrators",
      );
    }
  }
}

export function getBootstrapAdministrators(
  environment: NodeJS.ProcessEnv,
): BootstrapAdministrator[] {
  const administrators: BootstrapAdministrator[] = [];

  for (const slot of bootstrapAdminSlots) {
    const name = environment[slot.name]?.trim();
    const phone = environment[slot.phone]?.trim();

    if (!name && !phone) {
      continue;
    }

    if (!name) {
      throw new Error(`Invalid environment variable: ${slot.name}`);
    }

    if (
      !phone ||
      !phonePattern.test(phone) ||
      administrators.some((administrator) => administrator.phone === phone)
    ) {
      throw new Error(`Invalid environment variable: ${slot.phone}`);
    }

    administrators.push({ name, phone });
  }

  if (administrators.length > 0 || !environment.BOOTSTRAP_ADMIN_PHONE?.trim()) {
    return administrators;
  }

  const phone = requireEnvironmentVariable(
    environment,
    "BOOTSTRAP_ADMIN_PHONE",
    phonePattern,
  );

  return [{ phone, name: null }];
}

function validateVapidConfiguration(environment: NodeJS.ProcessEnv): void {
  const subject = requireEnvironmentVariable(environment, "VAPID_SUBJECT");

  if (!subject.startsWith("mailto:") && !isExactOrigin(subject)) {
    throw new Error("Invalid environment variable: VAPID_SUBJECT");
  }

  for (const [name, length] of [
    ["VAPID_PUBLIC_KEY", 65],
    ["VAPID_PRIVATE_KEY", 32],
  ] as const) {
    const value = requireEnvironmentVariable(environment, name);

    if (
      !/^[A-Za-z0-9_-]+$/.test(value) ||
      Buffer.from(value, "base64url").length !== length
    ) {
      throw new Error(`Invalid environment variable: ${name}`);
    }
  }
}

export function getCorsOrigins(environment: {
  CORS_ORIGINS?: string | undefined;
}): string[] {
  const value = requireEnvironmentVariable(environment, "CORS_ORIGINS");
  const origins = value.split(",");

  if (
    new Set(origins).size !== origins.length ||
    origins.some((origin) => !isExactOrigin(origin))
  ) {
    throw new Error("Invalid environment variable: CORS_ORIGINS");
  }

  return origins;
}

export function shouldUseSecureCookies(
  environment: string | undefined,
): boolean {
  return environment !== localEnvironment;
}

function validateEnvironmentSpecificVariables(
  environment: NodeJS.ProcessEnv,
  nodeEnvironment: DeliveryEnvironment,
): void {
  const administrators = getBootstrapAdministrators(environment);
  const smsProvider = environment.AUTH_SMS_PROVIDER;

  if (smsProvider === smsPilotProvider) {
    validateSmsPilotConfiguration(environment, nodeEnvironment, administrators);

    return;
  }

  if (smsProvider !== undefined && smsProvider !== "") {
    throw new Error("Invalid environment variable: AUTH_SMS_PROVIDER");
  }

  if (developmentEnvironments.some((value) => value === nodeEnvironment)) {
    if (
      nodeEnvironment === "development" &&
      (environment.SMS_PILOT_API_KEY || environment.SMS_PILOT_TEST_PHONE)
    ) {
      throw new Error("Invalid environment variable: AUTH_SMS_PROVIDER");
    }

    validateOtpCode(environment, "AUTH_DEVELOPMENT_OTP");

    return;
  }

  if (nodeEnvironment === "staging") {
    const otpMode = requireEnvironmentVariable(environment, "AUTH_OTP_MODE");

    if (otpMode !== "staging_test") {
      throw new Error("Invalid environment variable: AUTH_OTP_MODE");
    }

    validateOtpCode(environment, "STAGING_TEST_OTP_CODE");

    const allowlist = requireEnvironmentVariable(
      environment,
      "STAGING_TEST_PHONE_ALLOWLIST",
    );
    const phones = allowlist.split(",");

    if (
      phones.some((phone) => !phonePattern.test(phone)) ||
      new Set(phones).size !== phones.length
    ) {
      throw new Error(
        "Invalid environment variable: STAGING_TEST_PHONE_ALLOWLIST",
      );
    }

    return;
  }

  requireEnvironmentVariable(environment, "SMS_RU_API_ID");
  requireEnvironmentVariable(environment, "SMS_RU_SENDER");
}

function validateSmsPilotConfiguration(
  environment: NodeJS.ProcessEnv,
  nodeEnvironment: DeliveryEnvironment,
  administrators: readonly BootstrapAdministrator[],
): void {
  if (nodeEnvironment === "staging") {
    throw new Error("Invalid environment variable: AUTH_SMS_PROVIDER");
  }

  const key = requireEnvironmentVariable(environment, "SMS_PILOT_API_KEY");

  if (
    key.length !== 64 ||
    /\s/.test(key) ||
    (nodeEnvironment !== localEnvironment && key === smsPilotEmulatorApiKey)
  ) {
    throw new Error("Invalid environment variable: SMS_PILOT_API_KEY");
  }

  if (nodeEnvironment === "production") {
    return;
  }

  const testPhone = requireEnvironmentVariable(
    environment,
    "SMS_PILOT_TEST_PHONE",
    phonePattern,
  );

  if (nodeEnvironment === "development") {
    if (administrators.length === 0) {
      throw new Error("Invalid environment variable: BOOTSTRAP_ADMIN_PHONE");
    }

    if (administrators.some(({ phone }) => phone === testPhone)) {
      throw new Error("Invalid environment variable: SMS_PILOT_TEST_PHONE");
    }
  }

  if (key === smsPilotEmulatorApiKey) {
    validateOtpCode(environment, "AUTH_DEVELOPMENT_OTP");
  }
}

function validateOtpCode(environment: NodeJS.ProcessEnv, name: string): void {
  requireEnvironmentVariable(environment, name, otpCodePattern);
}

function isExactOrigin(value: string): boolean {
  try {
    const origin = new URL(value);

    return (
      (origin.protocol === "http:" || origin.protocol === "https:") &&
      origin.origin === value
    );
  } catch {
    return false;
  }
}
