export interface OrderActionDialogCopy {
  readonly title: string;
  readonly description: string;
  readonly action: string;
}

export interface OrderActionDialogProps {
  readonly mode: "reject" | "issue" | null;
  readonly reason: string;
  readonly pending: boolean;
  readonly actionUnavailable: boolean;
  /** Блокирует отправку, когда действие недоступно в состоянии очереди. */
  readonly commandsDisabled: boolean;
}

export interface OrderActionDialogEmits {
  close: [];
  submit: [];
  "update:reason": [reason: string];
}
