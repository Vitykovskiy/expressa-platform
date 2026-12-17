import type { CustomerPresentation } from "./Users.types";

export interface CustomerRowProps {
  readonly customer: CustomerPresentation;
}

export interface CustomerRowEmits {
  openCustomer: [id: string, trigger: globalThis.HTMLButtonElement];
}
