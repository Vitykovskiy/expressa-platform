import type { AppSection } from "../../navigation.types";

export interface SourceToastProps {
  readonly message: string;
  readonly type: "success" | "info" | "warning" | "error";
}

export interface SourceToastEmits {
  dismiss: [];
}

export type OperationNoticeScope =
  AppSection | "auth" | "navigation" | "notifications";

export interface OperationNotice extends SourceToastProps {
  readonly id: number;
  readonly scope: OperationNoticeScope;
}
