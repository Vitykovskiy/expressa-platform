import type { AppSection } from "../../navigation.types";

export interface SourceToastProps {
  readonly message: string;
  readonly type: "success" | "info" | "warning" | "error";
}

export interface SourceToastEmits {
  dismiss: [];
}

export type OperationNoticeScope =
  AppSection | "auth" | "auth-phone" | "navigation" | "notifications";

export interface OperationNotice extends SourceToastProps {
  readonly id: number;
  readonly scope: OperationNoticeScope;
}
