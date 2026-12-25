import type {
  SettingsDraft,
  SettingsFieldErrors,
  SettingsTab,
} from "../settings.types";

export interface SettingsFieldsProps {
  readonly tab: SettingsTab;
  readonly modelValue: SettingsDraft;
  readonly disabled: boolean;
  readonly errors: SettingsFieldErrors | null;
}

export interface SettingsFieldsEmits {
  "update:modelValue": [value: SettingsDraft];
}
