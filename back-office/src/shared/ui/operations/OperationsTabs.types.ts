export interface OperationsTabOption {
  readonly id: string;
  readonly label: string;
}

export interface OperationsTabsProps {
  readonly options: readonly OperationsTabOption[];
  readonly modelValue: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface OperationsTabsEmits {
  "update:modelValue": [value: string];
}
