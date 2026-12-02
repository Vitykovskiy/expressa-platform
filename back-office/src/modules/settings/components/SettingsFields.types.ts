import type { SettingsDraft, SettingsFieldErrors } from "../settings.types";

export interface SettingsFieldsProps {
  readonly modelValue: SettingsDraft;
  readonly disabled: boolean;
  readonly errors: SettingsFieldErrors | null;
}

export interface SettingsFieldsEmits {
  "update:modelValue": [value: SettingsDraft];
}
