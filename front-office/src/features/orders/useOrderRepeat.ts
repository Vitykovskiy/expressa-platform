import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCartStore } from "@/entities/customer/model/cart.store";
import type {
  CartItem,
  ConfiguredCartItemDraft,
} from "@/entities/customer/model/customer.types";
import { toCartItemDraft } from "@/entities/customer/model/product-configuration";
import { useSessionStore } from "@/entities/customer/model/session.store";
import { apiClientKey } from "@/shared/api/client";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import type { CustomerOrder, OrderItem } from "@/shared/api/orders.api";
import {
  createPublicMenuApi,
  type PublicMenuProduct,
} from "@/shared/api/public-menu.api";
import { routePaths } from "@/shared/config/customer-routes.constants";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { isOrderIssued } from "./order-status";
import { orderRepeatMessages } from "./useOrderRepeat.constants";
import type { PreparedOrderRepeat } from "./useOrderRepeat.types";

export function useOrderRepeat() {
  const route = useRoute();
  const router = useRouter();
  const cartStore = useCartStore();
  const sessionStore = useSessionStore();
  const apiClient = inject(apiClientKey);
  const { notify } = useCustomerNotifications();
  const pendingOrderId = ref<string | null>(null);
  const failedOrderId = ref<string | null>(null);
  const preparedRepeat = shallowRef<PreparedOrderRepeat | null>(null);
  const confirmationOpen = computed(() => preparedRepeat.value !== null);
  const returnFocusTo = shallowRef<HTMLElement | null>(null);
  let repeatRevision = 0;

  watch([() => sessionStore.currentUser?.id, () => route.path], reset);
  onBeforeUnmount(reset);

  async function prepare(
    order: CustomerOrder,
    trigger?: EventTarget | null,
  ): Promise<void> {
    if (
      pendingOrderId.value !== null ||
      confirmationOpen.value ||
      !isOrderIssued(order) ||
      apiClient === undefined
    ) {
      return;
    }

    const accountId = sessionStore.currentUser?.id;

    if (accountId === undefined) {
      return;
    }

    const revision = ++repeatRevision;
    const sourcePath = route.path;
    const isCurrent = () =>
      revision === repeatRevision &&
      sessionStore.currentUser?.id === accountId &&
      route.path === sourcePath;

    pendingOrderId.value = order.id;
    returnFocusTo.value = trigger instanceof HTMLElement ? trigger : null;

    try {
      const menu = await createPublicMenuApi(apiClient).getMenu();

      if (!isCurrent()) {
        return;
      }

      const repeat = {
        orderId: order.id,
        items: createRepeatItems(
          order,
          menu.categories.flatMap((category) => category.products),
        ),
        isCurrent,
      };

      failedOrderId.value = null;
      if (cartStore.items.length > 0) {
        preparedRepeat.value = repeat;

        return;
      }

      if (!(await commitRepeat(repeat)) && isCurrent()) {
        failedOrderId.value = order.id;
      }
    } catch (error) {
      if (isCurrent()) {
        failedOrderId.value = order.id;
        notify(
          getCustomerErrorMessage(error, orderRepeatMessages.prepareFailed),
        );
      }
    } finally {
      if (isCurrent()) {
        pendingOrderId.value = null;
      }
    }
  }

  async function confirm(): Promise<void> {
    const repeat = preparedRepeat.value;

    if (
      repeat === null ||
      pendingOrderId.value !== null ||
      !repeat.isCurrent()
    ) {
      return;
    }

    pendingOrderId.value = repeat.orderId;

    try {
      await commitRepeat(repeat);
    } finally {
      if (repeat.isCurrent()) {
        pendingOrderId.value = null;
      }
    }
  }

  function closeConfirmation(open: boolean): void {
    if (!open) {
      preparedRepeat.value = null;
    }
  }

  async function commitRepeat(repeat: PreparedOrderRepeat): Promise<boolean> {
    try {
      cartStore.applyRepeat(repeat.items);
    } catch {
      notify(orderRepeatMessages.persistFailed);

      return false;
    }

    preparedRepeat.value = null;
    await openCart(repeat.isCurrent);

    return true;
  }

  async function openCart(isCurrent: () => boolean): Promise<void> {
    let navigationFailed: boolean;

    try {
      navigationFailed = Boolean(await router.push(routePaths.cart));
    } catch {
      navigationFailed = true;
    }

    if (navigationFailed && isCurrent()) {
      notify(orderRepeatMessages.navigationFailed);
    }
  }

  function reset(): void {
    repeatRevision += 1;
    pendingOrderId.value = null;
    failedOrderId.value = null;
    returnFocusTo.value = null;
    preparedRepeat.value = null;
  }

  return {
    confirmationOpen,
    failedOrderId,
    pendingOrderId,
    returnFocusTo,
    prepare,
    confirm,
    closeConfirmation,
  };
}

function createRepeatItems(
  source: CustomerOrder,
  products: PublicMenuProduct[],
): CartItem[] {
  const items: CartItem[] = [];

  for (const item of source.items) {
    const product = products.find(
      (candidate) => candidate.id === item.productId,
    );

    if (product === undefined || !product.isAvailable) {
      continue;
    }

    const draft = toCartItemDraft({
      product,
      quantity: item.quantity,
      selectedModifierGroups: product.modifierGroups.map((group) => ({
        groupId: group.id,
        optionIds: item.modifiers
          .filter((modifier) =>
            group.options.some(
              (option) => option.id === modifier.modifierOptionId,
            ),
          )
          .map((modifier) => modifier.modifierOptionId),
      })),
      selectedPriceChoiceId: item.priceChoiceId,
    });

    if (
      draft === null ||
      (draft.selectedPriceChoice?.id ?? null) !== item.priceChoiceId
    ) {
      continue;
    }

    if (!doesDraftPreserveModifiers(draft, item.modifiers)) {
      continue;
    }

    items.push({ ...draft, id: `repeat-${items.length}` });
  }

  return items;
}

function doesDraftPreserveModifiers(
  draft: ConfiguredCartItemDraft,
  originalModifiers: OrderItem["modifiers"],
): boolean {
  return (
    draft.selectedModifierOptions.length === originalModifiers.length &&
    originalModifiers.every((modifier) =>
      draft.selectedModifierOptions.some(
        (option) => option.id === modifier.modifierOptionId,
      ),
    )
  );
}
