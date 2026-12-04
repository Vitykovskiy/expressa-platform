import type { SettingsDraft, SettingsFieldErrors } from "../settings.types";
import type { SettingsFieldsEmits } from "./SettingsFields.types";

export interface SettingsFormProps {
  readonly modelValue: SettingsDraft;
  readonly saving: boolean;
  readonly canSave: boolean;
  readonly locked: boolean;
  readonly errors: SettingsFieldErrors | null;
}

export interface SettingsFormEmits extends SettingsFieldsEmits {
  save: [];
}
