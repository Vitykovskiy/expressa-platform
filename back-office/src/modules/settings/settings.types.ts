import type { AccessTokenSource } from "../../shared/api/request.types";
import type { REMINDER_FIELDS, SETTINGS_TABS } from "./settings.constants";

export type ReminderKey = (typeof REMINDER_FIELDS)[number]["key"];
export type SettingsTab = (typeof SETTINGS_TABS)[number]["key"];
export type Reminders<T> = Readonly<
  Record<Exclude<ReminderKey, "maxReminders">, T> & {
    maxReminders: T extends string ? string : number | null;
    criticalMode: "from" | "every";
    secondSeconds: number;
    criticalSeconds: number;
    criticalMinutes: number;
  }
>;

export interface DailyHours {
  readonly opensAt: string;
  readonly closesAt: string;
}

export interface SettingsInput {
  readonly weeklyHours: readonly DailyHours[];
  readonly slotCapacity: number;
  readonly orderReminders?: Reminders<number>;
}

export interface SettingsDraft {
  readonly weeklyHours: readonly DailyHours[];
  readonly slotCapacity: string;
  readonly orderReminders: Reminders<string> | null;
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
  readonly reminders: Partial<Record<ReminderKey, string>>;
}

export type SettingsPhase = "idle" | "loading" | "ready" | "error";
