export interface UiDialogProps {
  label?: string;
  modelValue?: boolean;
  returnFocusTo?:
    HTMLElement | { $el: unknown } | (() => HTMLElement | null) | null;
}

export interface UiDialogEmits {
  "update:modelValue": [value: boolean];
}
