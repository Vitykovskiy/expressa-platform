<template>
  <SlotPickerScreen
    :choices="choices"
    :selection="selection"
    :loading="loading"
    :read-failed="readFailed"
    :intake-closed="intakeClosed"
    :day-label="dayLabel"
    :reconfirmed-total-rub="checkout.reconfirmedTotal"
    :busy="busy"
    :locked="locked"
    :can-submit="canSubmit"
    :message="message"
    @select="select"
    @confirm="submit"
    @refresh="load"
    @back="back"
  />
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, shallowRef } from "vue";
import { useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { useCartStore } from "@/entities/customer/model/cart.store";
import { useMenuStore } from "@/entities/customer/model/menu.store";
import { getCartConfigurationProblems } from "@/features/checkout/cart-availability";
import { useCheckoutStore } from "@/features/checkout/checkout.store";
import {
  checkoutErrorCodes,
  checkoutMessages,
  checkoutStatuses,
} from "@/features/checkout/checkout.store.constants";
import SlotPickerScreen from "@/features/checkout/SlotPickerScreen.vue";
import { apiClientKey } from "@/shared/api/client";
import { createPickupSlotsApi } from "@/shared/api/pickup-slots.api";
import { pickupSlotDurationMs } from "@/shared/api/pickup-slots.api.constants";
import { routePaths } from "@/shared/config/customer-routes.constants";
import {
  formatServiceTimeRange,
  getServiceDay,
} from "@/shared/lib/service-time";
import { serviceTimeZone } from "@/shared/lib/service-time.constants";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { usePickupSelection } from "@/features/checkout/usePickupSelection";
import { automaticPickupSelection } from "@/features/checkout/usePickupSelection.constants";

const client = inject(apiClientKey);

if (client === undefined) {
  throw new Error("Pickup API is not configured");
}

const pickupApi = createPickupSlotsApi(client);
const router = useRouter();
const session = useSessionStore();
const cart = useCartStore();
const menu = useMenuStore();
const checkout = useCheckoutStore();
const { notify } = useCustomerNotifications();
let mounted = true;
const preparationPending = shallowRef(false);
const busy = computed(
  () =>
    preparationPending.value || checkout.status === checkoutStatuses.submitting,
);
const pendingRetry = computed(
  () =>
    checkout.hasPendingAttemptFor(session.currentUser?.id) &&
    checkout.errorCode === checkoutErrorCodes.network,
);
const locked = computed(() => busy.value || pendingRetry.value);
const hasLockedAttempt = computed(
  () => locked.value && checkout.hasPendingAttemptFor(session.currentUser?.id),
);
const pickup = usePickupSelection({
  locked,
  loadAvailability: () => {
    if (session.accessToken === null) {
      throw new Error("Customer session is required");
    }

    return session.readProtected(
      (token) => pickupApi.load(token),
      () => mounted,
    );
  },
});
const { loading, load, readFailed, select } = pickup;
const intakeClosed = computed(
  () =>
    checkout.errorCode === checkoutErrorCodes.intakeClosed ||
    pickup.intakeClosed.value,
);
const selection = computed(() =>
  hasLockedAttempt.value
    ? (checkout.attempt?.request.pickupSlotStart ?? automaticPickupSelection)
    : pickup.selection.value,
);
const choices = computed(() => {
  const selectedStart = selection.value;

  if (
    !hasLockedAttempt.value ||
    selectedStart === null ||
    selectedStart === automaticPickupSelection
  ) {
    return pickup.choices.value;
  }

  if (
    pickup.choices.value.some((choice) => choice.startsAt === selectedStart)
  ) {
    return pickup.choices.value;
  }

  const end = new Date(
    Date.parse(selectedStart) + pickupSlotDurationMs,
  ).toISOString();

  return [
    {
      startsAt: selectedStart,
      label: formatServiceTimeRange(selectedStart, end),
      available: true,
    },
  ];
});
const dayLabel = computed(() => {
  const selectedStart = selection.value;

  if (
    hasLockedAttempt.value &&
    selectedStart !== null &&
    selectedStart !== automaticPickupSelection &&
    getServiceDay(Date.parse(selectedStart)) !== pickup.currentServiceDay.value
  ) {
    return new Date(selectedStart).toLocaleDateString("ru-RU", {
      timeZone: serviceTimeZone,
    });
  }

  return "Сегодня";
});
const message = computed(() => {
  if (hasLockedAttempt.value) {
    return null;
  }

  return intakeClosed.value
    ? checkoutMessages.intakeClosed
    : pickup.message.value;
});
const canSubmit = computed(
  () =>
    !busy.value &&
    (pendingRetry.value ||
      (pickup.canSubmit.value &&
        checkout.errorCode !== checkoutErrorCodes.itemUnavailable &&
        !intakeClosed.value)),
);
const hasPickupConflict = computed(
  () =>
    checkout.errorCode === checkoutErrorCodes.pickupUnavailable ||
    checkout.errorCode === checkoutErrorCodes.capacityUnavailable,
);

onMounted(async () => {
  if (cart.items.length === 0) {
    await router.replace(routePaths.cart);

    return;
  }

  if (session.currentUser !== null) {
    checkout.restoreAttempt(session.currentUser.id, cart.items);
  }

  if (pendingRetry.value) {
    return;
  }

  if (menu.status !== "ready") {
    await menu.load();
    if (!mounted) {
      return;
    }

    if (menu.status === "error") {
      await router.replace(routePaths.cart);

      return;
    }
  }

  if (hasPickupConflict.value) {
    await pickup.recoverConflict(checkout.rejectedPickupSlotStart);

    return;
  }

  await load();
});

onUnmounted(() => {
  mounted = false;
});

async function submit(): Promise<void> {
  const owner = session.currentUser;

  if (!canSubmit.value || session.accessToken === null || owner === null) {
    return;
  }

  const generation = session.generation;
  const ownsCheckout = () =>
    mounted && session.ownsProtectedRead(generation, owner.id);
  const isNewAttempt = !checkout.hasPendingAttemptFor(owner.id);

  if (
    checkout.sessionRefreshRequired ||
    (isNewAttempt && menu.status !== "ready")
  ) {
    preparationPending.value = true;
    try {
      if (checkout.sessionRefreshRequired) {
        await session.requireAccessToken(session.accessToken ?? undefined);
      }

      if (isNewAttempt && mounted && session.currentUser?.id === owner.id) {
        await menu.load();
      }
    } catch {
      if (ownsCheckout()) {
        notify(checkoutMessages.retryFailed, "error");
      }

      return;
    } finally {
      preparationPending.value = false;
    }

    if (!ownsCheckout()) {
      return;
    }
  }

  if (session.status !== "authenticated" || session.accessToken === null) {
    notify(checkoutMessages.retryFailed, "error");

    return;
  }

  if (!canSubmit.value) {
    return;
  }

  if (isNewAttempt) {
    if (menu.menu === null) {
      notify(checkoutMessages.menuReadFailed, "error");

      return;
    }

    const products = menu.menu.categories.flatMap(
      (category) => category.products,
    );

    if (cart.hasOversizedPosition) {
      await router.push(routePaths.cart);
      notify(checkoutMessages.reducePositionQuantity, "warning");

      return;
    }

    const [invalid] = getCartConfigurationProblems(cart.items, products);

    if (invalid) {
      await router.push(routePaths.cart);
      notify(
        invalid.problem === "options-required"
          ? checkoutMessages.chooseRequiredOptions
          : checkoutMessages.itemUnavailable,
        "warning",
      );

      return;
    }
  }

  let accessToken: string;

  preparationPending.value = true;

  try {
    accessToken = await session.requireAccessToken();
  } catch {
    if (ownsCheckout()) {
      notify(checkoutMessages.retryFailed, "error");
    }

    return;
  } finally {
    preparationPending.value = false;
  }

  if (!ownsCheckout() || !canSubmit.value) {
    return;
  }

  const requestedStart = selection.value;

  await checkout.submit({
    accessToken,
    customerId: owner.id,
    cartItems: cart.items,
    comment: cart.comment,
    ...(requestedStart === automaticPickupSelection || requestedStart === null
      ? {}
      : { pickupSlotStart: requestedStart }),
  });

  if (!session.ownsProtectedRead(generation, owner.id)) {
    return;
  }

  const purchase = checkout.confirmedPurchase;

  if (purchase?.customerId === owner.id) {
    const durableCartCleared = cart.clearConfirmedPurchase(
      purchase.cartSnapshot,
    );

    checkout.finishConfirmedPurchase(durableCartCleared);
    if (mounted) {
      await router.push(`${routePaths.orders}/${purchase.orderId}`);
    }

    return;
  }

  if (!mounted) {
    return;
  }

  if (hasPickupConflict.value) {
    const conflictMessage = checkout.errorMessage;

    await pickup.recoverConflict(requestedStart);
    if (mounted && !readFailed.value && conflictMessage !== null) {
      notify(conflictMessage, "warning");
    }

    return;
  }

  if (checkout.errorCode === checkoutErrorCodes.itemUnavailable) {
    const message = checkout.errorMessage ?? checkoutMessages.itemUnavailable;

    await router.replace(routePaths.cart);
    notify(message, "error");

    return;
  }

  if (checkout.errorMessage !== null) {
    notify(
      checkout.errorMessage,
      checkout.status === checkoutStatuses.reconfirmationRequired
        ? "warning"
        : "error",
    );
  }
}

function back(): void {
  if (!busy.value) {
    void router.push(routePaths.cart);
  }
}
</script>
