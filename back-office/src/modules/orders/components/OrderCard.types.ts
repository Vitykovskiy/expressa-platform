export type OrderPresentationStage =
  "created" | "confirmed" | "ready" | "rejected" | "closed";

export interface OrderCardLine {
  readonly key: string;
  readonly label: string;
  readonly modifiers: string | null;
  readonly total: string;
}

export interface OrderCardEvent {
  readonly key: string;
  readonly label: string;
}

export interface OrderCardModel {
  readonly id: string;
  readonly number: string;
  readonly stage: OrderPresentationStage;
  readonly createdLabel: string;
  readonly pickupLabel: string;
  readonly customerId: string | null;
  readonly customerName: string;
  readonly customerPhone: string;
  readonly totalLabel: string;
  readonly lines: readonly OrderCardLine[];
  readonly statuses: readonly OrderCardEvent[];
  readonly comment: string | null;
  readonly rejectionReason: string | null;
}

export interface OrderCardProps {
  readonly order: OrderCardModel;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly linked: boolean;
}

export interface OrderCardEmits {
  openCustomer: [id: string, trigger: globalThis.HTMLButtonElement];
  confirm: [id: string];
  reject: [id: string];
  ready: [id: string];
  issue: [id: string];
}
