import { defineStore } from "pinia";
import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import { getOperationsFormState } from "../../shared/ui/operations/operations-form-state";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { readSettings, saveSettings } from "./settings.api";
import { SETTINGS_MESSAGES } from "./settings.constants";
import { rebaseSettingsDraft, settingsToDraft } from "./settings.mapper";
import { validateSettingsDraft } from "./settings.validation";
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
  const readRevision = shallowRef(0);
  const writeController = shallowRef<AbortController | null>(null);
  const active = shallowRef(false);
  const sessionExpired = shallowRef(false);
  let context: SettingsContext | null = null;
  let readController: AbortController | null = null;

  const validation = computed(() =>
    draft.value === null ? null : validateSettingsDraft(draft.value),
  );

  const dirty = computed(() => {
    const baseline = confirmed.value;

    if (draft.value === null || baseline === null) {
      return false;
    }

    return (
      draft.value.opensAt !== baseline.opensAt ||
      draft.value.closesAt !== baseline.closesAt ||
      draft.value.slotCapacity !== baseline.slotCapacity
    );
  });

  const formState = computed(() =>
    getOperationsFormState(dirty.value, writeController.value !== null),
  );
  const saving = computed(() => formState.value === "pending");
  const editingDisabled = computed(
    () => saving.value || phase.value !== "ready" || !active.value,
  );
  const canSave = computed(
    () =>
      !editingDisabled.value &&
      formState.value === "dirty" &&
      validation.value?.input != null,
  );
  const fieldErrors = computed(() =>
    dirty.value ? (validation.value?.errors ?? null) : null,
  );

  function reset() {
    context = null;
    active.value = false;
    readController?.abort();
    writeController.value?.abort();
    readController = null;
    writeController.value = null;
    confirmed.value = null;
    draft.value = null;
    phase.value = "idle";
    sessionExpired.value = false;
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
    readController?.abort();
    readController = null;
    // Отправленная запись остаётся у хранилища до ответа или смены сеанса.
    if (phase.value === "loading") {
      phase.value = confirmed.value === null ? "idle" : "ready";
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
    readRevision.value += 1;
    phase.value = "ready";
  }

  async function save() {
    const submitted = validation.value?.input;
    const requestContext = context;

    if (!canSave.value || !submitted || requestContext === null) {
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
    readRevision: readonly(readRevision),
    sessionExpired: readonly(sessionExpired),
    canSave,
    saving,
    editingDisabled,
    fieldErrors,
    activate,
    deactivate,
    reset,
    refresh,
    updateDraft,
    save,
  };
});
