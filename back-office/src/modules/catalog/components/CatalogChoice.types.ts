export interface CatalogChoiceProps {
  readonly modelValue: boolean;
  readonly label: string;
  readonly hint?: string;
  readonly disabled?: boolean;
  readonly kind?: "checkbox" | "switch";
}

export interface CatalogChoiceEmits {
  "update:modelValue": [value: boolean];
}
