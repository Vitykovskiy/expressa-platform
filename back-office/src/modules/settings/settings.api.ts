import type { AccessTokenSource } from "../../shared/api/request.types";
import { requestApi } from "../../shared/api/request";
import {
  isStaffAccessDenied,
  parseApiHttpError,
} from "../../shared/api/http-error";
import type { ApiResult } from "../../shared/api/request.types";
import { SETTINGS_ENDPOINT } from "./settings.constants";
import { isSettingsDto } from "./settings.dto";
import { mapSettings, sameWeeklyHours } from "./settings.mapper";
import { sameReminders } from "./reminder-settings";
import type {
  SettingsInput,
  SettingsReadOutcome,
  SettingsSaveOutcome,
} from "./settings.types";

export async function readSettings(
  accessToken: AccessTokenSource,
  signal: AbortSignal,
): Promise<SettingsReadOutcome> {
  const result = await requestApi(SETTINGS_ENDPOINT, {
    method: "GET",
    accessToken,
    signal,
  });

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind === "aborted") {
    return { kind: "cancelled" };
  }

  const settings = mapSettingsResponse(result);

  return settings === null ? { kind: "failed" } : { kind: "loaded", settings };
}

export async function saveSettings(
  accessToken: AccessTokenSource,
  input: SettingsInput,
  signal: AbortSignal,
): Promise<SettingsSaveOutcome> {
  const result = await requestApi(SETTINGS_ENDPOINT, {
    method: "PUT",
    accessToken,
    signal,
    body: input,
  });

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (
    result.kind === "http" &&
    result.status === 400 &&
    parseApiHttpError(result.body)?.code === "VALIDATION_ERROR"
  ) {
    return { kind: "rejected" };
  }

  const settings = mapSettingsResponse(result);

  // Подтверждаем запись только после сверки сохранённых значений.
  if (
    settings === null ||
    settings.slotCapacity !== input.slotCapacity ||
    !sameReminders(settings.orderReminders, input.orderReminders) ||
    !sameWeeklyHours(settings.weeklyHours, input.weeklyHours)
  ) {
    return { kind: "failed" };
  }

  return { kind: "confirmed", settings };
}

function mapSettingsResponse(result: ApiResult): SettingsInput | null {
  if (
    result.kind !== "http" ||
    result.status !== 200 ||
    !isSettingsDto(result.body)
  ) {
    return null;
  }

  return mapSettings(result.body);
}
