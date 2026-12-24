import type { ConfiguredCartItemDraft } from "./customer.types";

export function calculateCartLineTotal(
  item: Pick<ConfiguredCartItemDraft, "unitTotal" | "quantity">,
): number {
  return item.unitTotal * item.quantity;
}
