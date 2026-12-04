import type { OperatingSettings } from "../domain/operating-settings.types";

export type OperatingSettingsResponse = Omit<OperatingSettings, "updatedAt"> & {
  updatedAt: string | null;
};
export type OperatingSettingsRequest = { requestId?: unknown };
