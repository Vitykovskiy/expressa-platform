import type { RussianPhone } from "../../auth/domain/phone.types";
import { phonePattern } from "./environment.constants";

export function parseStagingOtpAllowlist(
  value: string | undefined,
): ReadonlySet<RussianPhone> {
  const invalidAllowlist =
    "Invalid environment variable: STAGING_TEST_PHONE_ALLOWLIST";
  const phones = value?.split(",");

  if (
    phones === undefined ||
    !phones.every((phone): phone is RussianPhone => phonePattern.test(phone))
  ) {
    throw new Error(invalidAllowlist);
  }

  const allowedPhones = new Set(phones);

  if (allowedPhones.size !== phones.length) {
    throw new Error(invalidAllowlist);
  }

  return allowedPhones;
}
