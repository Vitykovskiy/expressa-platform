import type { AuthStep } from "../useAuthEntry.types";
import type { ToastContent } from "../../../shared/ui/SourceToast/SourceToast.types";

export interface AuthCardProps {
  readonly step: AuthStep;
  readonly phone: string;
  readonly code: string;
  readonly phoneInvalid: boolean;
  readonly phoneError: string;
  readonly sendNotice: ToastContent | null;
  readonly offersExistingCode: boolean;
  readonly sending: boolean;
  readonly resendSeconds: number;
  readonly canSend: boolean;
  readonly canConfirm: boolean;
}

export interface AuthCardEmits {
  phoneChanged: [value: string];
  codeChanged: [value: string];
  sendRequested: [];
  existingCodeRequested: [];
  confirmRequested: [];
  changeNumberRequested: [];
  invalidPhoneSubmitted: [];
}
