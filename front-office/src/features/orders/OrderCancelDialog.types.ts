export type OrderCancelDialogProps = {
  modelValue: boolean;
  pending: boolean;
  orderNumber: string;
  returnFocusTo: () => HTMLElement | null;
};

export type OrderCancelDialogEmits = {
  "update:modelValue": [value: boolean];
  confirm: [];
};
