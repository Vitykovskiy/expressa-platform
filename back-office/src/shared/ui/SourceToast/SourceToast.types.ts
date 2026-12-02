import type { AppSection } from "../../navigation.types";

export interface ToastContent {
  readonly message: string;
  readonly type: "success" | "info" | "warning" | "error";
}

export interface SourceToastProps {
  readonly notice: ToastContent & { readonly id: string | number };
  readonly visible: boolean;
  readonly dialog: globalThis.HTMLElement | null;
  readonly timeout: number;
}

export interface SourceToastEmits {
  dismiss: [id: string | number];
}

export interface SourceToastSlots {
  action?(props: { noticeId: string | number }): unknown;
}

export type OperationNoticeScope =
  AppSection | "auth" | "auth-phone" | "navigation" | "notifications";

export interface OperationNotice extends ToastContent {
  readonly id: number;
  readonly scope: OperationNoticeScope;
}
