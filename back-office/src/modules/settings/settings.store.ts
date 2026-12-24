import { defineStore } from "pinia";
import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { readSettings, saveSettings } from "./settings.api";
import { sameReminders } from "./reminder-settings";
import { SETTINGS_MESSAGES } from "./settings.constants";
import {
  rebaseSettingsDraft,
  sameWeeklyHours,
  settingsToDraft,
} from "./settings.mapper";
import {
  parseSettingsCapacity,
  validateSettingsDraft,
} from "./settings.validation";
import type {
  SettingsContext,
  SettingsDraft,
  SettingsPhase,
} from "./settings.types";

export const useSettingsStore = defineStore("operating-settings", () => {
  const notice = useOperationNoticeStore();
  const confirmed = shallowRef<SettingsDraft | null>(null);
  const draft = shallowRef<SettingsDraft | null>(null);
  const phase = shallowRef<SettingsPhase>("idle");
  const readInterrupted = shallowRef(false);
  const writeController = shallowRef<AbortController | null>(null);
  const active = shallowRef(false);
  const sessionExpired = shallowRef(false);
  let context: SettingsContext | null = null;
  let readController: AbortController | null = null;

  const validation = computed(() =>
    draft.value === null ? null : validateSettingsDraft(draft.value),
  );

  const dirty = computed(() => {
    const current = draft.value;
    const baseline = confirmed.value;

    if (current === null || baseline === null) {
      return false;
    }

    return (
      parseSettingsCapacity(current.slotCapacity) !==
        parseSettingsCapacity(baseline.slotCapacity) ||
      !sameWeeklyHours(current.weeklyHours, baseline.weeklyHours) ||
      !sameReminders(current.orderReminders, baseline.orderReminders)
    );
  });

  const readFailed = computed(
    () => readInterrupted.value || phase.value === "error",
  );
  const saving = computed(() => writeController.value !== null);
  const editingDisabled = computed(
    () =>
      saving.value ||
      phase.value !== "ready" ||
      readInterrupted.value ||
      !active.value,
  );
  const savableInput = computed(() =>
    editingDisabled.value || !dirty.value
      ? null
      : (validation.value?.input ?? null),
  );
  const canSave = computed(() => savableInput.value !== null);
  const fieldErrors = computed(() =>
    dirty.value ? (validation.value?.errors ?? null) : null,
  );

  function reset() {
    context = null;
    active.value = false;
    cancelRead();
    writeController.value?.abort();
    writeController.value = null;
    confirmed.value = null;
    draft.value = null;
    phase.value = "idle";
    readInterrupted.value = false;
    sessionExpired.value = false;
  }

  function cancelRead() {
    const controller = readController;

    readController = null;
    controller?.abort();
  }

  function expire() {
    reset();
    sessionExpired.value = true;
  }

  async function activate(next: SettingsContext) {
    if (
      context?.identityId !== next.identityId ||
      context.accessToken !== next.accessToken
    ) {
      reset();
      context = { ...next };
    }

    active.value = true;
    await refresh();
  }

  function deactivate() {
    active.value = false;
    cancelRead();
    // Отправленная запись остаётся у хранилища до ответа или смены сеанса.
    if (phase.value === "loading") {
      phase.value = confirmed.value === null ? "idle" : "ready";
    }
  }

  function interruptRead() {
    if (context === null) {
      return;
    }

    readInterrupted.value = true;
    cancelRead();

    if (phase.value === "loading") {
      phase.value = "error";
    }
  }

  function updateDraft(next: SettingsDraft) {
    if (editingDisabled.value || draft.value === null) {
      return;
    }

    draft.value = { ...next };
  }

  async function refresh() {
    if (
      context === null ||
      !active.value ||
      readController !== null ||
      saving.value
    ) {
      return;
    }

    const requestContext = context;
    const controller = new AbortController();

    readController = controller;
    phase.value = "loading";
    const outcome = await readSettings(
      requestContext.accessToken,
      controller.signal,
    );

    if (readController !== controller || context !== requestContext) {
      return;
    }

    readController = null;

    if (outcome.kind === "session-expired") {
      expire();

      return;
    }

    if (outcome.kind !== "loaded") {
      phase.value = "error";

      return;
    }

    const fresh = settingsToDraft(outcome.settings);

    draft.value =
      confirmed.value === null || draft.value === null
        ? fresh
        : rebaseSettingsDraft(draft.value, confirmed.value, fresh);
    confirmed.value = fresh;
    readInterrupted.value = false;
    phase.value = "ready";
  }

  async function save() {
    const submitted = savableInput.value;
    const requestContext = context;

    if (submitted === null || requestContext === null) {
      return;
    }

    const controller = new AbortController();

    writeController.value = controller;
    notice.clear("settings");
    const outcome = await saveSettings(
      requestContext.accessToken,
      submitted,
      controller.signal,
    );

    if (writeController.value !== controller || context !== requestContext) {
      return;
    }

    writeController.value = null;

    if (outcome.kind === "session-expired") {
      expire();

      return;
    }

    if (outcome.kind !== "confirmed") {
      notice.show(
        "error",
        outcome.kind === "rejected"
          ? SETTINGS_MESSAGES.rejected
          : SETTINGS_MESSAGES.saveFailed,
        "settings",
      );

      return;
    }

    const fresh = settingsToDraft(outcome.settings);

    confirmed.value = fresh;
    draft.value = fresh;
    notice.show("success", SETTINGS_MESSAGES.saved, "settings");
  }

  onScopeDispose(reset);

  return {
    draft: readonly(draft),
    phase: readonly(phase),
    readFailed,
    sessionExpired: readonly(sessionExpired),
    canSave,
    dirty,
    saving,
    editingDisabled,
    fieldErrors,
    activate,
    deactivate,
    interruptRead,
    reset,
    refresh,
    updateDraft,
    save,
  };
});
