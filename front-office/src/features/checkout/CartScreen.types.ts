import type { CartItem } from "@/entities/customer/model/customer.types";
import type { CheckoutStatus } from "./checkout.store.types";

type CartIntakeRecovery = {
  pending: boolean;
  /** Последний подтверждённый отказ сохраняется до успешного свежего чтения. */
  confirmedClosed: boolean;
};

type CartScreenBaseProps = {
  intakeRecovery?: CartIntakeRecovery;
  /** Позиция списка в CSS px перед открытием редактора; браузер ограничивает высотой списка. */
  listScrollTop?: number;
  acceptsNewOrders?: boolean;
  itemsLocked?: boolean;
  pendingTotal?: number | undefined;
  requiresPhoneConfirmation?: boolean;
  items: CartItem[];
  unavailableItemIds?: string[];
  optionHints?: ReadonlyMap<string, string>;
  sizeRequiredItemIds?: string[];
  reviewChanges?: boolean;
};

type CartScreenReconfirmationProps = CartScreenBaseProps & {
  checkoutState: "reconfirmation-required";
  reconfirmedTotalRub: number;
};

type CartScreenRegularProps = CartScreenBaseProps & {
  checkoutState?: Exclude<CheckoutStatus, "reconfirmation-required">;
  reconfirmedTotalRub?: never;
};

export type CartScreenProps =
  CartScreenReconfirmationProps | CartScreenRegularProps;

export type CartScreenEmits = {
  editItem: [itemId: string, listScrollTop: number];
  removeItem: [itemId: string];
  updateQuantity: [itemId: string, nextQuantity: number];
  continueShopping: [];
  checkout: [];
};
