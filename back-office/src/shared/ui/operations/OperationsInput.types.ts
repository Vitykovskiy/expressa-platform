import type { InputHTMLAttributes } from "vue";

interface OperationsInputOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface OperationsInputProps {
  readonly label: string;
  // Число и время тоже остаются строкой: разбор и пустое значение принадлежат форме.
  readonly modelValue: string;
  readonly type?:
    | "text"
    | "search"
    | "number"
    | "time"
    | "tel"
    | "select"
    | "reason"
    | "textarea";
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly hideLabel?: boolean;
  readonly options?: readonly OperationsInputOption[];
  readonly required?: boolean;
  readonly invalid?: boolean;
  readonly step?: string | number;
  readonly autocomplete?: string;
  readonly autofocus?: boolean;
  readonly describedBy?: string | undefined;
  readonly inputmode?: InputHTMLAttributes["inputmode"];
}

export interface OperationsInputEmits {
  "update:modelValue": [value: string];
}
