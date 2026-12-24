export interface AuthCardProps {
  readonly isPhoneEntry: boolean;
  readonly phone: string;
  readonly code: string;
  readonly deliveryMessage: string;
  readonly phoneInvalid: boolean;
  readonly codeInvalid: boolean;
  readonly entryError: string;
  readonly verificationUncertain: boolean;
  readonly sending: boolean;
  readonly resendSeconds: number;
  readonly canSend: boolean;
  readonly canConfirm: boolean;
}

export interface AuthCardEmits {
  phoneChanged: [value: string];
  codeChanged: [value: string];
  sendRequested: [];
  confirmRequested: [];
  changeNumberRequested: [];
}
