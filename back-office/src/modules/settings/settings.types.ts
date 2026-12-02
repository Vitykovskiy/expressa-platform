import type { serviceTimeZone } from "../../shared/service-time.constants";

export interface DailyHours {
  readonly opensAt: string;
  readonly closesAt: string;
}

export interface SettingsInput {
  readonly weeklyHours: readonly DailyHours[];
  readonly slotCapacity: number;
}

export interface OperatingSettings extends SettingsInput {
  readonly slotMinutes: 10;
  readonly timeZone: typeof serviceTimeZone;
  readonly updatedAt: string | null;
}

export interface SettingsDraft {
  readonly weeklyHours: readonly DailyHours[];
  readonly slotCapacity: string;
}

export interface SettingsContext {
  readonly identityId: string;
  readonly accessToken: string;
}

export type SettingsReadOutcome =
  | { readonly kind: "loaded"; readonly settings: OperatingSettings }
  | { readonly kind: "failed" | "cancelled" | "session-expired" };

export type SettingsSaveOutcome =
  | { readonly kind: "confirmed"; readonly settings: OperatingSettings }
  | { readonly kind: "rejected" }
  | { readonly kind: "failed" }
  | { readonly kind: "session-expired" };

export interface SettingsFieldErrors {
  readonly hours: readonly {
    readonly opensAt: boolean;
    readonly closesAt: boolean;
    readonly message: string;
  }[];
  readonly capacity: string;
}

export type SettingsPhase = "idle" | "loading" | "ready" | "error";
