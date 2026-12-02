import { defineStore } from "pinia";
import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { changeAvailability, readAvailability } from "./availability.api";
import { AVAILABILITY_MESSAGES } from "./availability.constants";
import type {
  AvailabilityContext,
  AvailabilityGroup,
  AvailabilityItem,
  AvailabilityPendingChange,
  AvailabilityScrollPosition,
  AvailabilityTarget,
} from "./availability.types";

export const useAvailabilityStore = defineStore("availability", () => {
  const notice = useOperationNoticeStore();
  const groups = shallowRef<readonly AvailabilityGroup[]>([]);
  const selectedGroup = shallowRef<string | null>(null);
  const phase = shallowRef<"idle" | "loading" | "ready" | "error">("idle");
  const pendingChange = shallowRef<AvailabilityPendingChange | null>(null);
  const stale = shallowRef(false);
  const readRevision = shallowRef(0);
  const sessionExpired = shallowRef(false);
  const scrollPosition = shallowRef<AvailabilityScrollPosition>({
    desktop: 0,
    mobile: 0,
  });
  let context: AvailabilityContext | null = null;
  let reading: AbortController | null = null;
  let writing: AbortController | null = null;

  const visibleGroups = computed(() =>
    groups.value.filter(
      (group) =>
        selectedGroup.value === null || group.key === selectedGroup.value,
    ),
  );

  function stopReading() {
    reading?.abort();
    reading = null;
  }

  function clear() {
    context = null;
    stale.value = false;
    stopReading();
    writing?.abort();
    writing = null;
    groups.value = [];
    selectedGroup.value = null;
    phase.value = "idle";
    pendingChange.value = null;
    sessionExpired.value = false;
    scrollPosition.value = { desktop: 0, mobile: 0 };
  }

  function rememberScroll(
    identityId: string,
    position: AvailabilityScrollPosition,
  ) {
    if (context?.identityId === identityId) {
      scrollPosition.value = position;
    }
  }

  async function activate(nextContext: AvailabilityContext) {
    if (
      context?.identityId !== nextContext.identityId ||
      context.accessToken !== nextContext.accessToken
    ) {
      clear();
      context = nextContext;
    }

    if (phase.value !== "ready" || stale.value) {
      await refresh();
    }
  }

  function invalidate() {
    stale.value = true;

    if (reading !== null) {
      stopReading();
      phase.value = "error";
    }
  }

  function deactivate() {
    // Уход со страницы прекращает обычное чтение, но сохраняет отправленную запись и её подтверждённое обновление.
    if (pendingChange.value !== null) {
      return;
    }

    stopReading();

    if (phase.value === "loading") {
      phase.value = "idle";
    }
  }

  function selectGroup(key: string | null) {
    if (key === null || groups.value.some((group) => group.key === key)) {
      selectedGroup.value = key;
    }
  }

  async function load() {
    const owner = context;

    if (owner === null || reading !== null) {
      return;
    }

    const controller = new AbortController();

    reading = controller;
    if (pendingChange.value === null) {
      phase.value = "loading";
    }

    const outcome = await readAvailability(
      owner.accessToken,
      controller.signal,
    );

    if (context !== owner || reading !== controller) {
      return;
    }

    reading = null;

    if (outcome.kind === "loaded") {
      stale.value = false;
      groups.value = outcome.groups;
      readRevision.value += 1;
      phase.value = "ready";

      if (
        selectedGroup.value !== null &&
        !outcome.groups.some((group) => group.key === selectedGroup.value)
      ) {
        selectedGroup.value = null;
      }

      return;
    }

    stale.value = true;
    phase.value = outcome.kind === "cancelled" ? "idle" : "error";

    if (outcome.kind === "session-expired") {
      sessionExpired.value = true;
    }
  }

  async function refresh() {
    if (pendingChange.value === null && !sessionExpired.value) {
      await load();
    }
  }

  async function toggle(target: AvailabilityTarget) {
    const owner = context;

    if (owner === null || sessionExpired.value) {
      return;
    }

    if (
      pendingChange.value !== null ||
      phase.value !== "ready" ||
      stale.value
    ) {
      return;
    }

    const current = findCurrentItem(target);

    if (current === undefined || current.disabledReason !== null) {
      return;
    }

    const controller = new AbortController();

    writing = controller;
    pendingChange.value = { target, phase: "sending" };
    notice.clear("availability");
    const outcome = await changeAvailability(
      owner.accessToken,
      target,
      !current.persistedAvailable,
      controller.signal,
    );

    if (context !== owner || writing !== controller) {
      return;
    }

    writing = null;

    if (outcome.kind === "session-expired") {
      sessionExpired.value = true;

      return;
    }

    if (outcome.kind === "failed") {
      pendingChange.value = null;
      notice.show("error", AVAILABILITY_MESSAGES.saveFailed, "availability");

      return;
    }

    // Ответ записи подтверждает одну строку; вся иерархия требует нового чтения.
    notice.show("success", AVAILABILITY_MESSAGES.saved, "availability");
    pendingChange.value = { target, phase: "refreshing" };
    await load();

    if (context === owner) {
      pendingChange.value = null;
    }
  }

  function findCurrentItem(
    target: AvailabilityTarget,
  ): AvailabilityItem | undefined {
    for (const group of groups.value) {
      for (const item of group.items) {
        if (item.id === target.id && item.type === target.type) {
          return item;
        }

        if (target.type !== "price-choice" || item.type !== "product") {
          continue;
        }

        const choice = item.children.find((child) => child.id === target.id);

        if (choice !== undefined) {
          return choice;
        }
      }
    }

    return undefined;
  }

  onScopeDispose(clear);

  return {
    groups: readonly(groups),
    selectedGroup: readonly(selectedGroup),
    visibleGroups,
    phase: readonly(phase),
    stale: readonly(stale),
    readRevision: readonly(readRevision),
    pendingChange: readonly(pendingChange),
    sessionExpired: readonly(sessionExpired),
    scrollPosition: readonly(scrollPosition),
    activate,
    deactivate,
    invalidate,
    selectGroup,
    toggle,
    refresh,
    clear,
    rememberScroll,
  };
});
