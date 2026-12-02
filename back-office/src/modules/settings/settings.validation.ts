import {
  SETTINGS_CAPACITY_MAX,
  SETTINGS_CAPACITY_PATTERN,
  SETTINGS_MESSAGES,
  SETTINGS_TIME_PATTERN,
} from "./settings.constants";
import type { SettingsDraft, SettingsInput } from "./settings.types";

export function isSettingsInputValid(value: SettingsInput): boolean {
  return hasValidHours(value) && hasValidCapacity(value.slotCapacity);
}

function hasValidHours(value: SettingsInput): boolean {
  // После проверки HH:mm строковый порядок совпадает с порядком часов.
  return (
    SETTINGS_TIME_PATTERN.test(value.opensAt) &&
    SETTINGS_TIME_PATTERN.test(value.closesAt) &&
    value.opensAt < value.closesAt
  );
}

function hasValidCapacity(capacity: number): boolean {
  return (
    Number.isInteger(capacity) &&
    capacity >= 1 &&
    capacity <= SETTINGS_CAPACITY_MAX
  );
}

export function validateSettingsDraft(draft: SettingsDraft) {
  const input = {
    opensAt: draft.opensAt,
    closesAt: draft.closesAt,
    slotCapacity: Number(draft.slotCapacity),
  };

  const hoursValid = hasValidHours(input);
  const capacityValid =
    SETTINGS_CAPACITY_PATTERN.test(draft.slotCapacity) &&
    hasValidCapacity(input.slotCapacity);

  return {
    input: hoursValid && capacityValid ? input : null,
    errors: {
      hours: hoursValid ? "" : SETTINGS_MESSAGES.invalidHours,
      capacity: capacityValid ? "" : SETTINGS_MESSAGES.invalidCapacity,
    },
  };
}
