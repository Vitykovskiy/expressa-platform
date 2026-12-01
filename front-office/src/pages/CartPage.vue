<template>
  <CartScreenEditor
    v-if="editingItem"
    :key="editingItem.id"
    :item="editingItem"
    @cancel="closeEditor"
    @save="saveItem"
  />
  <CartScreen
    v-else
    v-bind="screenProps"
    @edit-item="editItem"
    @checkout="checkout"
    @continue-shopping="continueShopping"
    @reconfirm="checkout"
    @remove-item="removeItem"
    @update-quantity="updateQuantity"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef } from "vue";
import { useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import CartScreen from "@/features/checkout/CartScreen.vue";
import CartScreenEditor from "@/features/checkout/CartScreenEditor.vue";
import type { CartScreenProps } from "@/features/checkout/CartScreen.types";
import { getCartConfigurationProblems } from "@/features/checkout/cart-availability";
import {
  checkoutErrorCodes,
  checkoutMessages,
  checkoutStatuses,
} from "@/features/checkout/checkout.store.constants";
import { useCheckoutStore } from "@/features/checkout/checkout.store";
import { useCartStore } from "@/entities/customer/model/cart.store";
import type { ConfiguredCartItemDraft } from "@/entities/customer/model/customer.types";
import { useMenuStore } from "@/entities/customer/model/menu.store";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { cartPageMessages, cartPageRoute } from "./CartPage.constants";

const router = useRouter();
const cartStore = useCartStore();
const checkoutStore = useCheckoutStore();
const menuStore = useMenuStore();
const sessionStore = useSessionStore();
const editingItemId = shallowRef<string | null>(null);
const cartListScrollTop = shallowRef(0);
const { notify } = useCustomerNotifications();
let mounted = true;

const intakeClosed = computed(
  () =>
    menuStore.menu?.acceptsNewOrders === false ||
    checkoutStore.errorCode === checkoutErrorCodes.intakeClosed,
);
const canCreateNewOrder = computed(
  () =>
    menuStore.status === "ready" &&
    menuStore.menu?.acceptsNewOrders === true &&
    !intakeClosed.value,
);
const configurationProblems = computed(() =>
  menuStore.menu === null
    ? []
    : getCartConfigurationProblems(
        cartStore.items,
        menuStore.menu.categories.flatMap((category) => category.products),
      ),
);
const unavailableItemIds = computed(() => {
  const unavailable = new Set(checkoutStore.unavailableCartItemIds);

  for (const { itemId, problem } of configurationProblems.value) {
    if (problem === "unavailable") {
      unavailable.add(itemId);
    }
  }

  return cartStore.items
    .filter((item) => unavailable.has(item.id))
    .map((item) => item.id);
});
const optionsRequiredItemIds = computed(() =>
  configurationProblems.value
    .filter(
      ({ itemId, problem }) =>
        problem === "options-required" &&
        !unavailableItemIds.value.includes(itemId),
    )
    .map(({ itemId }) => itemId),
);

const editingItem = computed(
  () => cartStore.items.find((item) => item.id === editingItemId.value) ?? null,
);

const screenProps = computed<CartScreenProps>(() => {
  const base = {
    acceptsNewOrders:
      checkoutStore.hasPendingAttemptFor(sessionStore.currentUser?.id) ||
      canCreateNewOrder.value,
    intakeRecovery: {
      status:
        menuStore.status === "idle" || menuStore.status === "loading"
          ? "pending"
          : "idle",
      confirmedClosed: intakeClosed.value,
    },
    listScrollTop: cartListScrollTop.value,
    itemsLocked: checkoutStore.hasPendingAttemptFor(
      sessionStore.currentUser?.id,
    ),
    items: cartStore.items,
    requiresPhoneConfirmation: sessionStore.status !== "authenticated",
    unavailableItemIds: unavailableItemIds.value,
    optionsRequiredItemIds: optionsRequiredItemIds.value,
  } satisfies Omit<CartScreenProps, "checkoutState" | "reconfirmedTotalRub">;

  if (checkoutStore.status === checkoutStatuses.reconfirmationRequired) {
    return {
      ...base,
      checkoutState: checkoutStatuses.reconfirmationRequired,
      reconfirmedTotalRub: getReconfirmedTotalRub(),
    };
  }

  return { ...base, checkoutState: checkoutStore.status };
});

onMounted(async () => {
  const customer = sessionStore.currentUser;

  if (customer !== null) {
    checkoutStore.restoreAttempt(customer.id, cartStore.items);
  }

  if (
    cartStore.items.length === 0 ||
    checkoutStore.hasPendingAttemptFor(customer?.id)
  ) {
    return;
  }

  cartStore.discardRetiredOptions();
  await menuStore.load(true);

  if (mounted && menuStore.status === "error") {
    notify(checkoutMessages.menuReadFailed, "error");
  }
});

onUnmounted(() => {
  mounted = false;
  cartStore.clearRepeatWarnings();
});

function editItem(itemId: string, listScrollTop: number): void {
  if (checkoutStore.hasPendingAttemptFor(sessionStore.currentUser?.id)) {
    return;
  }

  cartListScrollTop.value = listScrollTop;
  editingItemId.value = itemId;
}

function closeEditor(): void {
  editingItemId.value = null;
}

function saveItem(draft: ConfiguredCartItemDraft): void {
  if (editingItemId.value === null) {
    return;
  }

  if (cartStore.updateConfigured(editingItemId.value, draft)) {
    checkoutStore.resetAfterCartChange();
  }

  void closeEditor();
}

function removeItem(itemId: string): void {
  if (checkoutStore.hasPendingAttemptFor(sessionStore.currentUser?.id)) {
    return;
  }

  checkoutStore.resetAfterCartChange();
  cartStore.replace(cartStore.items.filter((item) => item.id !== itemId));
}

function updateQuantity(itemId: string, quantity: number): void {
  if (checkoutStore.hasPendingAttemptFor(sessionStore.currentUser?.id)) {
    return;
  }

  checkoutStore.resetAfterCartChange();
  cartStore.replace(
    cartStore.items.map((item) =>
      item.id === itemId ? { ...item, quantity } : item,
    ),
  );
}

function continueShopping(): void {
  void router.push(cartPageRoute.menu);
}

async function checkout(): Promise<void> {
  const isRetry = checkoutStore.hasPendingAttemptFor(
    sessionStore.currentUser?.id,
  );

  if (!isRetry && unavailableItemIds.value.length > 0) {
    notify(checkoutMessages.removeUnavailableItems, "warning");

    return;
  }

  if (!isRetry && optionsRequiredItemIds.value.length > 0) {
    notify(checkoutMessages.chooseRequiredOptions, "warning");

    return;
  }

  if (!isRetry && cartStore.hasOversizedPosition) {
    notify(checkoutMessages.reducePositionQuantity, "warning");

    return;
  }

  if (!isRetry && !canCreateNewOrder.value) {
    return;
  }

  if (
    sessionStore.status !== "authenticated" ||
    sessionStore.accessToken === null
  ) {
    await router.push({
      path: cartPageRoute.authPhone,
      query: { returnTo: "/checkout/pickup" },
    });

    return;
  }

  await router.push("/checkout/pickup");
}

function getReconfirmedTotalRub(): number {
  if (checkoutStore.reconfirmedTotal === null) {
    throw new Error(cartPageMessages.invalidReconfirmedTotal);
  }

  return checkoutStore.reconfirmedTotal;
}
</script>
