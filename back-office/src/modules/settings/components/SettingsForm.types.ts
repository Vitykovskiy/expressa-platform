import type { SettingsDraft, SettingsFieldErrors } from "../settings.types";

export interface SettingsFormProps {
  readonly modelValue: SettingsDraft;
  readonly saving: boolean;
  readonly canSave: boolean;
  readonly locked: boolean;
  readonly errors: SettingsFieldErrors | null;
}

export interface SettingsFormEmits {
  "update:modelValue": [value: SettingsDraft];
  save: [];
}
