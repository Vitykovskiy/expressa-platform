import { inject, onUnmounted, ref, shallowRef, watch } from "vue";
import { useRouter } from "vue-router";

import { useCartStore } from "@/entities/customer/model/cart.store";
import type {
  CartItem,
  ConfiguredCartItemDraft,
} from "@/entities/customer/model/customer.types";
import { isRetiredModifierOption } from "@/entities/customer/model/retired-modifier-options";
import { useSessionStore } from "@/entities/customer/model/session.store";
import { toCartItemDraft } from "@/features/menu/product-configuration";
import { apiClientKey } from "@/shared/api/client";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import type { CustomerOrder, OrderItem } from "@/shared/api/orders.api";
import {
  createPublicMenuApi,
  type PublicMenuProduct,
} from "@/shared/api/public-menu.api";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";

export function useOrderRepeat() {
  const router = useRouter();
  const cartStore = useCartStore();
  const sessionStore = useSessionStore();
  const apiClient = inject(apiClientKey);
  const { notify } = useCustomerNotifications();
  const pendingOrderId = ref<string | null>(null);
  const failedOrderId = ref<string | null>(null);
  const confirmationOpen = ref(false);
  const returnFocusTo = shallowRef<HTMLElement | null>(null);
  let preparedItems: CartItem[] | null = null;
  let operation = 0;

  watch(() => sessionStore.currentUser?.id, reset);
  watch(confirmationOpen, (open) => {
    if (!open) {
      preparedItems = null;
    }
  });
  onUnmounted(reset);

  async function prepare(
    order: CustomerOrder,
    trigger: unknown,
  ): Promise<void> {
    if (
      pendingOrderId.value !== null ||
      confirmationOpen.value ||
      order.stage !== "ISSUED" ||
      order.rejection != null ||
      apiClient === undefined
    ) {
      return;
    }

    const accountId = sessionStore.currentUser?.id;

    if (accountId === undefined) {
      return;
    }

    const owner = ++operation;

    pendingOrderId.value = order.id;
    returnFocusTo.value = trigger instanceof HTMLElement ? trigger : null;

    try {
      const menu = await createPublicMenuApi(apiClient).getMenu();

      if (owner !== operation || sessionStore.currentUser?.id !== accountId) {
        return;
      }

      const items = createRepeatItems(
        order,
        menu.categories.flatMap((category) => category.products),
      );

      failedOrderId.value = null;
      if (cartStore.items.length === 0) {
        await applyRepeat(items);

        return;
      }

      preparedItems = items;
      confirmationOpen.value = true;
    } catch (error) {
      if (owner === operation && sessionStore.currentUser?.id === accountId) {
        failedOrderId.value = order.id;
        notify(
          getCustomerErrorMessage(
            error,
            "Не удалось подготовить повтор заказа. Попробуйте ещё раз.",
          ),
        );
      }
    } finally {
      if (owner === operation) {
        pendingOrderId.value = null;
      }
    }
  }

  async function confirm(): Promise<void> {
    if (preparedItems === null) {
      return;
    }

    const items = preparedItems;

    preparedItems = null;
    confirmationOpen.value = false;
    await applyRepeat(items);
  }

  async function applyRepeat(items: CartItem[]): Promise<void> {
    cartStore.applyRepeat(items);
    await router.push("/cart");
  }

  function reset(): void {
    operation += 1;
    pendingOrderId.value = null;
    failedOrderId.value = null;
    confirmationOpen.value = false;
    returnFocusTo.value = null;
    preparedItems = null;
  }

  return {
    confirmationOpen,
    failedOrderId,
    pendingOrderId,
    returnFocusTo,
    prepare,
    confirm,
    reset,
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

    const originalModifiers = item.modifiers.filter(
      ({ modifierOptionId, priceDelta }) =>
        !isRetiredModifierOption(modifierOptionId, priceDelta),
    );
    const draft = toCartItemDraft({
      product,
      quantity: item.quantity,
      selectedModifierGroups: product.modifierGroups.map((group) => ({
        groupId: group.id,
        optionIds: originalModifiers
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
      !doesDraftPreserveModifiers(draft, originalModifiers)
    ) {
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
