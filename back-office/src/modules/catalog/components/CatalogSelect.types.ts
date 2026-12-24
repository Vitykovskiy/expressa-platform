export interface CatalogSelectOption {
  readonly value: string;
  readonly label: string;
  readonly selectedLabel?: string;
  readonly hint?: string;
  readonly disabled?: boolean;
}

export interface CatalogSelectProps {
  readonly modelValue: string;
  readonly options: readonly CatalogSelectOption[];
  readonly label: string;
  readonly placeholder?: string;
  readonly disabled: boolean;
  readonly required?: boolean;
  readonly hideLabel?: boolean;
  readonly navigation?: boolean;
}

export interface CatalogSelectEmits {
  "update:modelValue": [value: string];
}
