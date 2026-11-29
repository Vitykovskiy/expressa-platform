export interface UiToggleProps {
  label: string;
  disabled?: boolean;
  loading?: boolean;
  modelValue?: boolean | null;
}

export interface UiToggleEmits {
  "update:modelValue": [value: boolean | null];
}
