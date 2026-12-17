import type { AccessTokenSource } from "../../shared/api/request.types";

export interface DailyHours {
  readonly opensAt: string;
  readonly closesAt: string;
}

export interface SettingsInput {
  readonly weeklyHours: readonly DailyHours[];
  readonly slotCapacity: number;
}

export interface SettingsDraft {
  readonly weeklyHours: readonly DailyHours[];
  readonly slotCapacity: string;
}

export interface SettingsContext {
  readonly identityId: string;
  readonly accessToken: AccessTokenSource;
}

export type SettingsReadOutcome =
  | { readonly kind: "loaded"; readonly settings: SettingsInput }
  | { readonly kind: "failed" | "cancelled" | "session-expired" };

export type SettingsSaveOutcome =
  | { readonly kind: "confirmed"; readonly settings: SettingsInput }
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
