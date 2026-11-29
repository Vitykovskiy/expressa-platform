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
import {
  computed,
  inject,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from "vue";
import { useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { useCartStore } from "@/entities/customer/model/cart.store";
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
import {
  formatServiceTimeRange,
  getServiceDay,
} from "@/shared/lib/service-time";
import { serviceTimeZone } from "@/shared/lib/service-time.constants";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { usePickupSelection } from "@/features/checkout/usePickupSelection";

const client = inject(apiClientKey);

if (client === undefined) {
  throw new Error("Pickup API is not configured");
}

const pickupApi = createPickupSlotsApi(client);
const router = useRouter();
const session = useSessionStore();
const cart = useCartStore();
const checkout = useCheckoutStore();
const { notify } = useCustomerNotifications();
let mounted = true;
const sessionRefreshPending = shallowRef(false);
const busy = computed(
  () =>
    sessionRefreshPending.value ||
    checkout.status === checkoutStatuses.submitting,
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
    ? (checkout.attempt?.request.pickupSlotStart ?? "automatic")
    : pickup.selection.value,
);
const choices = computed(() => {
  const selectedStart = selection.value;

  if (
    !hasLockedAttempt.value ||
    selectedStart === null ||
    selectedStart === "automatic"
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
    selectedStart !== "automatic" &&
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

watch(readFailed, (failed) => {
  if (failed) {
    notify(checkoutMessages.pickupReadFailed, "error");
  }
});

onMounted(async () => {
  if (cart.items.length === 0) {
    await router.replace("/cart");

    return;
  }

  if (session.currentUser !== null) {
    checkout.restoreAttempt(session.currentUser.id, cart.items);
  }

  if (pendingRetry.value) {
    return;
  }

  if (
    checkout.errorCode === checkoutErrorCodes.pickupUnavailable ||
    checkout.errorCode === checkoutErrorCodes.capacityUnavailable
  ) {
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

  if (checkout.sessionRefreshRequired) {
    sessionRefreshPending.value = true;
    try {
      await session.bootstrap();
    } finally {
      sessionRefreshPending.value = false;
    }

    if (!mounted || session.currentUser?.id !== owner.id) {
      return;
    }
  }

  if (session.status !== "authenticated" || session.accessToken === null) {
    notify(checkoutMessages.retryFailed, "error");

    return;
  }

  const requestedStart = selection.value;

  if (pendingRetry.value) {
    await checkout.retry(session.accessToken, owner.id);
  } else {
    const submission = {
      accessToken: session.accessToken,
      customerId: owner.id,
      cartItems: cart.items,
      ...(requestedStart === "automatic" || requestedStart === null
        ? {}
        : { pickupSlotStart: requestedStart }),
    };

    if (checkout.status === checkoutStatuses.reconfirmationRequired) {
      await checkout.reconfirm(submission);
    } else {
      await checkout.confirm(submission);
    }
  }

  if (session.currentUser?.id !== owner.id) {
    return;
  }

  if (
    checkout.status === checkoutStatuses.succeeded &&
    checkout.order !== null
  ) {
    const orderId = checkout.order.id;

    cart.clear();
    checkout.clearAttempt();
    await router.push(`/orders/${orderId}`);

    return;
  }

  if (!mounted) {
    return;
  }

  if (
    checkout.errorCode === checkoutErrorCodes.pickupUnavailable ||
    checkout.errorCode === checkoutErrorCodes.capacityUnavailable
  ) {
    const conflictMessage = checkout.errorMessage;

    await pickup.recoverConflict(requestedStart);
    if (mounted && !readFailed.value && conflictMessage !== null) {
      notify(conflictMessage, "warning");
    }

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
    void router.push("/cart");
  }
}
</script>
