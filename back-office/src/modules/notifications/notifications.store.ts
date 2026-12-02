import { defineStore } from "pinia";
import { computed, readonly, shallowRef } from "vue";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { changePush, inspectPush, readPushKey } from "./notifications.api";
import { PUSH_MESSAGES } from "./notifications.constants";
import {
  nativePushProof,
  nativePushSupported,
  prepareNativePush,
} from "./native-push";
import type {
  PushCommand,
  PushContext,
  PushInspection,
  PushProof,
} from "./notifications.types";
import type { LogoutProofSupplier } from "../session/session.types";

export const useNotificationsStore = defineStore("notifications", () => {
  const notice = useOperationNoticeStore();
  const open = shallowRef(false);
  const firstEntryPrompt = shallowRef(false);
  const promptedIdentities = new Set<string>();
  const busy = shallowRef(false);
  const permissionGranted = shallowRef(false);
  const inspection = shallowRef<PushInspection | null>(null);
  const sessionExpired = shallowRef(false);
  let activeContext: PushContext | null = null;
  let preparedPush: Awaited<ReturnType<typeof prepareNativePush>> = null;
  let subscriptionProof: PushProof | null = null;

  const enabled = computed(
    () =>
      permissionGranted.value && inspection.value?.association === "current",
  );

  function reset() {
    activeContext = null;
    preparedPush = null;
    subscriptionProof = null;
    open.value = false;
    firstEntryPrompt.value = false;
    busy.value = false;
    permissionGranted.value = false;
    inspection.value = null;
    sessionExpired.value = false;
  }

  function activate(next: PushContext) {
    if (
      activeContext?.identityId !== next.identityId ||
      activeContext.accessToken !== next.accessToken
    ) {
      reset();
      activeContext = next;
    }
  }

  function show() {
    if (activeContext === null) {
      return;
    }

    open.value = true;
    void refresh();
  }

  function close() {
    open.value = false;
  }

  async function offerOnFirstEntry() {
    const owner = activeContext;

    if (owner === null || !nativePushSupported()) {
      return;
    }

    const promptedKey = `expressa:order-notifications-offered:${owner.identityId}`;

    if (promptedIdentities.has(owner.identityId) || wasPrompted(promptedKey)) {
      return;
    }

    if (globalThis.Notification.permission === "granted") {
      await refresh(false);

      if (
        activeContext !== owner ||
        inspection.value === null ||
        enabled.value
      ) {
        return;
      }
    }

    if (open.value) {
      return;
    }

    promptedIdentities.add(owner.identityId);
    markPrompted(promptedKey);
    firstEntryPrompt.value = true;
  }

  function dismissFirstEntryPrompt() {
    firstEntryPrompt.value = false;
  }

  function enableFromFirstEntry() {
    dismissFirstEntryPrompt();
    void setEnabled(true);
  }

  async function prepare(requestContext: PushContext) {
    if (preparedPush !== null) {
      return preparedPush;
    }

    const key = await readPushKey(requestContext.accessToken);

    if (activeContext !== requestContext) {
      return null;
    }

    if (key.kind === "expired") {
      expireSession();
    }

    if (key.kind !== "confirmed") {
      return null;
    }

    const prepared = await prepareNativePush(key.value);

    if (activeContext !== requestContext) {
      return null;
    }

    preparedPush = prepared;

    return prepared;
  }

  async function inspectSubscription(
    requestContext: PushContext,
    subscription: globalThis.PushSubscription | null,
  ) {
    if (activeContext !== requestContext) {
      return null;
    }

    if (subscription === null) {
      subscriptionProof = null;
      inspection.value = { association: "none", version: null };

      return inspection.value;
    }

    const proof = nativePushProof(subscription);

    if (proof === null) {
      subscriptionProof = null;
      inspection.value = null;

      return null;
    }

    const outcome = await inspectPush(requestContext.accessToken, proof);

    if (activeContext !== requestContext) {
      return null;
    }

    if (outcome.kind === "expired") {
      expireSession();

      return null;
    }

    if (outcome.kind !== "confirmed") {
      if (!sameProof(proof, subscriptionProof)) {
        subscriptionProof = null;
        inspection.value = null;
      }

      return null;
    }

    subscriptionProof = proof;
    inspection.value = outcome.value;

    return outcome.value;
  }

  async function refresh(interactive = true) {
    const requestContext = activeContext;

    if (
      requestContext === null ||
      (interactive && !open.value) ||
      busy.value ||
      !nativePushSupported()
    ) {
      return;
    }

    busy.value = true;
    permissionGranted.value = globalThis.Notification.permission === "granted";

    try {
      const prepared = await prepare(requestContext);

      if (prepared !== null) {
        const subscription =
          await prepared.registration.pushManager.getSubscription();

        if (await inspectSubscription(requestContext, subscription)) {
          return;
        }
      }

      if (interactive) {
        reportInspectionFailure(requestContext);
      }
    } catch {
      if (interactive) {
        reportInspectionFailure(requestContext);
      }
    } finally {
      if (activeContext === requestContext) {
        busy.value = false;
      }
    }
  }

  function reportInspectionFailure(requestContext: PushContext) {
    if (activeContext === requestContext && open.value) {
      notice.show("error", PUSH_MESSAGES.inspectionFailed, "notifications");
    }
  }

  async function setEnabled(value: boolean) {
    const requestContext = activeContext;

    if (requestContext === null || busy.value) {
      return;
    }

    notice.clear("notifications");

    if (!nativePushSupported()) {
      notice.show("info", PUSH_MESSAGES.unsupported, "notifications");

      return;
    }

    const action = value ? "enable" : "disable";

    busy.value = true;

    try {
      if (value) {
        // Нативный запрос разрешения запускается прямо из жеста сотрудника.
        const permission = await globalThis.Notification.requestPermission();

        if (activeContext !== requestContext) {
          return;
        }

        permissionGranted.value = permission === "granted";

        if (!permissionGranted.value) {
          notice.show("warning", PUSH_MESSAGES.denied, "notifications");

          return;
        }
      }

      const prepared = await prepare(requestContext);

      if (activeContext !== requestContext) {
        return;
      }

      if (prepared === null) {
        notice.show("error", PUSH_MESSAGES.failed[action], "notifications");

        return;
      }

      let subscription =
        await prepared.registration.pushManager.getSubscription();

      if (activeContext !== requestContext) {
        return;
      }

      if (value && subscription === null) {
        subscription = await prepared.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: prepared.key,
        });
      }

      const association = await inspectSubscription(
        requestContext,
        subscription,
      );

      if (activeContext !== requestContext) {
        return;
      }

      if (association === null) {
        notice.show("error", PUSH_MESSAGES.failed[action], "notifications");

        return;
      }

      if (association.association === "other") {
        if (value) {
          notice.show("warning", PUSH_MESSAGES.otherAccount, "notifications");
        }

        return;
      }

      if (
        value === (association.association === "current") ||
        subscriptionProof === null
      ) {
        return;
      }

      await submitAssociation(
        {
          action,
          proof: subscriptionProof,
          expectedVersion: association.version,
        },
        requestContext,
        subscription,
      );
    } catch {
      if (activeContext === requestContext) {
        notice.show("error", PUSH_MESSAGES.failed[action], "notifications");
      }
    } finally {
      if (activeContext === requestContext) {
        busy.value = false;
      }
    }
  }

  async function submitAssociation(
    command: PushCommand,
    requestContext: PushContext,
    subscription: globalThis.PushSubscription | null,
  ) {
    const outcome = await changePush(requestContext.accessToken, command);

    if (activeContext !== requestContext) {
      return;
    }

    if (outcome.kind === "expired") {
      expireSession();

      return;
    }

    if (outcome.kind === "confirmed") {
      inspection.value = {
        association: outcome.value === null ? "none" : "current",
        version: outcome.value,
      };
      notice.show(
        "success",
        PUSH_MESSAGES.changed[command.action],
        "notifications",
      );

      return;
    }

    // Чтение восстанавливает состояние переключателя. Повтор записи остаётся явным.
    await inspectSubscription(requestContext, subscription);

    if (activeContext === requestContext) {
      const message =
        outcome.kind === "unknown"
          ? PUSH_MESSAGES.changeUnconfirmed
          : PUSH_MESSAGES.failed[command.action];

      notice.show("error", message, "notifications");
    }
  }

  /**
   * Фиксирует собственный подтверждённый proof до перехода session в pending.
   * Supplier после сброса store только читает native-подписку: отсутствие,
   * ошибка, отмена или несовпадение дают null для session-only logout (ADR-009).
   */
  function logoutProofSupplier(
    requestContext: PushContext,
  ): LogoutProofSupplier {
    const registration = preparedPush?.registration;
    const confirmedProof = confirmedOwnProof(requestContext);

    return async (signal) => {
      if (
        confirmedProof === null ||
        registration === undefined ||
        signal.aborted
      ) {
        return null;
      }

      try {
        const subscription = await registration.pushManager.getSubscription();
        const currentProof =
          subscription === null ? null : nativePushProof(subscription);

        if (signal.aborted || !sameProof(confirmedProof, currentProof)) {
          return null;
        }

        return currentProof;
      } catch {
        return null;
      }
    };
  }

  function confirmedOwnProof(requestContext: PushContext): PushProof | null {
    if (activeContext?.identityId !== requestContext.identityId) {
      return null;
    }

    if (activeContext.accessToken !== requestContext.accessToken) {
      return null;
    }

    if (busy.value || inspection.value?.association !== "current") {
      return null;
    }

    return subscriptionProof;
  }

  function expireSession() {
    reset();
    sessionExpired.value = true;
  }

  return {
    firstEntryPrompt: readonly(firstEntryPrompt),
    offerOnFirstEntry,
    dismissFirstEntryPrompt,
    enableFromFirstEntry,
    busy: readonly(busy),
    enabled,
    sessionExpired: readonly(sessionExpired),
    activate,
    reset,
    show,
    close,
    refresh,
    setEnabled,
    logoutProofSupplier,
  };
});

function sameProof(left: PushProof, right: PushProof | null) {
  return (
    right !== null &&
    left.endpoint === right.endpoint &&
    left.keys.p256dh === right.keys.p256dh &&
    left.keys.auth === right.keys.auth
  );
}

function wasPrompted(key: string) {
  try {
    return globalThis.localStorage.getItem(key) === "1";
  } catch {
    // При недоступном storage действует память текущей страницы.
    return false;
  }
}

function markPrompted(key: string) {
  try {
    globalThis.localStorage.setItem(key, "1");
  } catch {
    // При недоступном storage действует память текущей страницы.
  }
}
