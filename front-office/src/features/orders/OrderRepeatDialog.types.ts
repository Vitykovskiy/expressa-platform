export interface OrderRepeatDialogProps {
  modelValue: boolean;
  returnFocusTo: HTMLElement | null;
}

export type OrderRepeatDialogEmits = {
  "update:modelValue": [value: boolean];
  confirm: [];
};
