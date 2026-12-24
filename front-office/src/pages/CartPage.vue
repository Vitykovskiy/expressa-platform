<template>
  <CartScreenEditor
    v-if="editingItem"
    :key="editingItem.id"
    :item="editingItem"
    @cancel="closeEditor"
    @save="saveItem"
  />
  <UiReadError
    v-else-if="waitingForMenu && menuStore.status === 'error'"
    message="Не удалось обновить корзину"
    @refresh="reloadMenu"
  />
  <p v-else-if="waitingForMenu" role="status" class="cart-loading">
    Обновляем корзину…
  </p>
  <CartScreen
    v-else
    v-bind="screenProps"
    v-model:comment="cartStore.comment"
    @edit-item="editItem"
    @checkout="checkout"
    @continue-shopping="continueShopping"
    @remove-item="removeItem"
    @update-quantity="updateQuantity"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef } from "vue";
import { useRouter } from "vue-router";

import UiReadError from "@/shared/ui/customer/read-error/UiReadError.vue";
import { useUpdateBlocker } from "@/shared/useUpdateBlocker";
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
import { maximumCartPositionQuantity } from "@/entities/customer/model/cart.store.constants";
import { useCartStore } from "@/entities/customer/model/cart.store";
import type { ConfiguredCartItemDraft } from "@/entities/customer/model/customer.types";
import { useMenuStore } from "@/entities/customer/model/menu.store";
import { routePaths } from "@/shared/config/customer-routes.constants";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { cartPageMessages } from "./CartPage.constants";

const router = useRouter();
const cartStore = useCartStore();
const checkoutStore = useCheckoutStore();
const menuStore = useMenuStore();
const sessionStore = useSessionStore();
const hasLoadedMenu = shallowRef(menuStore.status === "ready");
const hasPendingAttempt = computed(() =>
  checkoutStore.hasPendingAttemptFor(sessionStore.currentUser?.id),
);
const waitingForMenu = computed(
  () =>
    cartStore.items.length > 0 &&
    !hasLoadedMenu.value &&
    !(hasPendingAttempt.value && menuStore.status === "error"),
);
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
  menuStore.menu === null || hasPendingAttempt.value
    ? []
    : getCartConfigurationProblems(
        cartStore.items,
        menuStore.menu.categories.flatMap((category) => category.products),
      ),
);
const unavailableItemIds = computed(() => {
  const unavailable = new Set(checkoutStore.unavailableCartItemIds);

  for (const { itemId, problem } of configurationProblems.value) {
    if (problem === "unavailable" || problem === "size-required") {
      unavailable.add(itemId);
    }
  }

  return cartStore.items
    .filter((item) => unavailable.has(item.id))
    .map((item) => item.id);
});
const sizeRequiredItemIds = computed(() =>
  configurationProblems.value
    .filter(({ problem }) => problem === "size-required")
    .map(({ itemId }) => itemId),
);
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

useUpdateBlocker(() => editingItem.value !== null);

const screenProps = computed<CartScreenProps>(() => {
  const base = {
    acceptsNewOrders: hasPendingAttempt.value || canCreateNewOrder.value,
    intakeRecovery: {
      pending: menuStore.status === "idle" || menuStore.status === "loading",
      confirmedClosed: intakeClosed.value,
    },
    listScrollTop: cartListScrollTop.value,
    itemsLocked: hasPendingAttempt.value,
    pendingTotal: hasPendingAttempt.value
      ? checkoutStore.attempt?.request.expectedTotal
      : undefined,
    items: cartStore.items,
    requiresPhoneConfirmation: sessionStore.status !== "authenticated",
    unavailableItemIds: unavailableItemIds.value,
    optionsRequiredItemIds: optionsRequiredItemIds.value,
    sizeRequiredItemIds: sizeRequiredItemIds.value,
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

onMounted(() => {
  document.addEventListener("visibilitychange", refreshVisibleCart);
  const customer = sessionStore.currentUser;

  if (customer !== null) {
    checkoutStore.restoreAttempt(customer.id, cartStore.items);
  }

  refreshVisibleCart();
});

function refreshVisibleCart(): void {
  if (!document.hidden && !editingItem.value && cartStore.items.length) {
    void reloadMenu();
  }
}

async function reloadMenu(): Promise<void> {
  await menuStore.load(true);

  if (menuStore.status === "ready") {
    hasLoadedMenu.value = true;
  }

  if (mounted && menuStore.status === "error" && !waitingForMenu.value) {
    notify(checkoutMessages.menuReadFailed, "error");
  }
}

onUnmounted(() => {
  mounted = false;
  document.removeEventListener("visibilitychange", refreshVisibleCart);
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

  if (!cartStore.updateConfigured(editingItemId.value, draft)) {
    notify(checkoutMessages.reducePositionQuantity, "warning");

    return;
  }

  checkoutStore.resetAfterCartChange();
  closeEditor();
  refreshVisibleCart();
}

function removeItem(itemId: string): void {
  if (checkoutStore.hasPendingAttemptFor(sessionStore.currentUser?.id)) {
    return;
  }

  checkoutStore.resetAfterCartChange();
  cartStore.replace(cartStore.items.filter((item) => item.id !== itemId));
  refreshVisibleCart();
}

function updateQuantity(itemId: string, quantity: number): void {
  const current = cartStore.items.find((item) => item.id === itemId);

  if (
    !current ||
    quantity < 1 ||
    (quantity > maximumCartPositionQuantity && quantity >= current.quantity)
  ) {
    return;
  }

  if (checkoutStore.hasPendingAttemptFor(sessionStore.currentUser?.id)) {
    return;
  }

  checkoutStore.resetAfterCartChange();
  cartStore.replace(
    cartStore.items.map((item) =>
      item.id === itemId ? { ...item, quantity } : item,
    ),
  );
  refreshVisibleCart();
}

function continueShopping(): void {
  void router.push(routePaths.home);
}

async function checkout(): Promise<void> {
  const isRetry = checkoutStore.hasPendingAttemptFor(
    sessionStore.currentUser?.id,
  );

  if (!isRetry && unavailableItemIds.value.length > 0) {
    notify(
      sizeRequiredItemIds.value.length
        ? checkoutMessages.chooseSize
        : checkoutMessages.removeUnavailableItems,
      "warning",
    );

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
      path: routePaths.authPhone,
      query: { returnTo: routePaths.checkoutPickup },
    });

    return;
  }

  await router.push(routePaths.checkoutPickup);
}

function getReconfirmedTotalRub(): number {
  if (checkoutStore.reconfirmedTotal === null) {
    throw new Error(cartPageMessages.invalidReconfirmedTotal);
  }

  return checkoutStore.reconfirmedTotal;
}
</script>

<style scoped>
.cart-loading {
  margin: auto;
  color: var(--customer-text);
}
</style>
