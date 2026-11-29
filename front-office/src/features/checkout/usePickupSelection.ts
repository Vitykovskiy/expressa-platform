import { computed, onUnmounted, readonly, shallowRef, watch } from "vue";
import type { PickupAvailability } from "@/shared/api/pickup-slots.api.types";
import { getServiceDay } from "@/shared/lib/service-time";
import { checkoutMessages } from "./checkout.store.constants";
import type { PickupSelectionDependencies } from "./usePickupSelection.types";

/** Выбор живёт отдельно от неизменяемой попытки отправки заказа. */
export function usePickupSelection(dependencies: PickupSelectionDependencies) {
  const availability = shallowRef<PickupAvailability | null>(null);
  const loading = shallowRef(false);
  const readFailed = shallowRef(false);
  const selection = shallowRef<string | null>(null);
  const rejectedStart = shallowRef<string | null>(null);
  const recoveringConflict = shallowRef(false);
  const observedAt = shallowRef(Date.now());
  let loadVersion = 0;
  let refreshedForDay: string | null = null;

  const currentServiceDay = computed(() => getServiceDay(observedAt.value));
  const choices = computed(() =>
    (availability.value?.choices ?? [])
      .filter(
        (choice) =>
          availability.value?.serverClock === undefined ||
          Date.parse(choice.startsAt) >= observedAt.value,
      )
      .map((choice) => ({
        ...choice,
        available: choice.available && choice.startsAt !== rejectedStart.value,
      })),
  );
  const hasCapacity = computed(() =>
    choices.value.some((choice) => choice.available),
  );
  const intakeClosed = computed(
    () => availability.value?.acceptsNewOrders === false,
  );
  const message = computed(() => {
    if (readFailed.value) {
      return null;
    }

    if (intakeClosed.value) {
      return checkoutMessages.intakeClosed;
    }

    if (!loading.value && !hasCapacity.value) {
      return "На сегодня свободного времени нет. Попробуйте в другой рабочий день.";
    }

    return null;
  });
  const canSubmit = computed(() => {
    if (
      dependencies.locked.value ||
      readFailed.value ||
      loading.value ||
      message.value !== null ||
      selection.value === null
    ) {
      return false;
    }

    return (
      selection.value === "automatic" ||
      choices.value.some(
        (choice) => choice.startsAt === selection.value && choice.available,
      )
    );
  });

  const clock = setInterval(syncClock, 1000);

  watch(
    [
      currentServiceDay,
      () => availability.value?.serviceDay,
      loading,
      dependencies.locked,
    ],
    ([day, loadedDay, pending, locked]) => {
      if (
        availability.value?.serverClock === undefined ||
        loadedDay === undefined ||
        loadedDay >= day ||
        pending ||
        locked ||
        intakeClosed.value ||
        refreshedForDay === day
      ) {
        return;
      }

      refreshedForDay = day;
      rejectedStart.value = null;
      recoveringConflict.value = false;
      void load();
    },
  );

  onUnmounted(() => {
    loadVersion += 1;
    clearInterval(clock);
  });

  function syncClock(): void {
    const serverClock = availability.value?.serverClock;

    observedAt.value =
      serverClock === undefined
        ? Date.now()
        : serverClock.timestamp + (performance.now() - serverClock.receivedAt);
  }

  async function load(): Promise<void> {
    if (dependencies.locked.value) {
      return;
    }

    const version = ++loadVersion;

    loading.value = true;
    readFailed.value = false;
    selection.value = null;
    try {
      const result = await dependencies.loadAvailability();

      if (version !== loadVersion) {
        return;
      }

      availability.value = result;
      syncClock();

      if (
        result.acceptsNewOrders &&
        hasCapacity.value &&
        !recoveringConflict.value
      ) {
        selection.value = "automatic";
      }
    } catch {
      if (version !== loadVersion) {
        return;
      }

      availability.value = null;
      readFailed.value = true;
    } finally {
      if (version === loadVersion) {
        loading.value = false;
      }
    }
  }

  function select(value: string): void {
    syncClock();
    if (
      dependencies.locked.value ||
      readFailed.value ||
      loading.value ||
      message.value !== null
    ) {
      return;
    }

    if (
      value !== "automatic" &&
      !choices.value.some(
        (choice) => choice.startsAt === value && choice.available,
      )
    ) {
      return;
    }

    selection.value = value;
  }

  async function recoverConflict(requestedStart: string | null): Promise<void> {
    rejectedStart.value =
      requestedStart === "automatic" ? null : requestedStart;
    selection.value = null;
    recoveringConflict.value = true;
    await load();
  }

  return {
    choices,
    currentServiceDay,
    intakeClosed,
    loading: readonly(loading),
    readFailed: readonly(readFailed),
    selection: readonly(selection),
    message,
    canSubmit,
    load,
    select,
    recoverConflict,
  };
}
