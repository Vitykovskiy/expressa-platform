import { requestApi } from "../../shared/api/request";
import {
  isStaffAccessDenied,
  parseApiHttpError,
} from "../../shared/api/http-error";
import { SETTINGS_ENDPOINT } from "./settings.constants";
import { isSettingsDto } from "./settings.dto";
import { mapSettings, sameSettings } from "./settings.mapper";
import type {
  SettingsInput,
  SettingsReadOutcome,
  SettingsSaveOutcome,
} from "./settings.types";

export async function readSettings(
  accessToken: string,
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

  if (
    result.kind !== "http" ||
    result.status !== 200 ||
    !isSettingsDto(result.body)
  ) {
    return { kind: "failed" };
  }

  return { kind: "loaded", settings: mapSettings(result.body) };
}

export async function saveSettings(
  accessToken: string,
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

  if (result.kind !== "http") {
    return { kind: "failed" };
  }

  if (
    result.status === 400 &&
    parseApiHttpError(result.body)?.code === "VALIDATION_ERROR"
  ) {
    return { kind: "rejected" };
  }

  // Только ответ записи с теми же часами и вместимостью подтверждает команду.
  if (
    result.status !== 200 ||
    !isSettingsDto(result.body) ||
    !sameSettings(result.body, input)
  ) {
    return { kind: "failed" };
  }

  return { kind: "confirmed", settings: mapSettings(result.body) };
}
