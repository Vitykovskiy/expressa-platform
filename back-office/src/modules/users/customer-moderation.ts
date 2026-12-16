import { computed, onMounted, onScopeDispose, shallowRef } from "vue";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { readCustomerDetails, sendUsersCommand } from "./users.api";
import { USERS_MESSAGES } from "./users.store.constants";
import type { CustomerDetails } from "./users.types";
import type {
  CustomerModerationEvents,
  CustomerModerationProps,
  CustomerModerationRead,
  CustomerModerationWrite,
} from "./customer-moderation.types";

export function useCustomerModeration(
  props: CustomerModerationProps,
  events: CustomerModerationEvents,
) {
  const notice = useOperationNoticeStore();
  const controller = new AbortController();
  const state = shallowRef<CustomerModerationRead>({ kind: "loading" });
  const saving = shallowRef(false);
  const confirming = shallowRef(false);
  const reason = shallowRef("");
  let previousWrite: CustomerModerationWrite | null = null;

  const customer = computed(() =>
    state.value.kind === "ready" ? state.value.customer : null,
  );
  const canSubmit = computed(
    () =>
      confirming.value &&
      !saving.value &&
      customer.value !== null &&
      (customer.value.blocked || reason.value.trim() !== ""),
  );
  const readError = computed(() => {
    if (state.value.kind === "missing") {
      return "Карточка клиента недоступна.";
    }

    if (state.value.kind !== "failed") {
      return "";
    }

    if (previousWrite?.acknowledged) {
      return "Не удалось обновить карточку после запроса. Повторите загрузку, чтобы проверить результат.";
    }

    return previousWrite
      ? "Не удалось узнать, сохранилось ли изменение. Обновите карточку перед повтором."
      : "Не удалось загрузить карточку клиента. Попробуйте ещё раз.";
  });

  async function load() {
    state.value = { kind: "loading" };
    const result = await readCustomerDetails(
      props.accessToken,
      props.customerId,
      controller.signal,
    );

    if (controller.signal.aborted) {
      return;
    }

    if (result.kind === "session-expired") {
      saving.value = false;
      events.sessionExpired();

      return;
    }

    if (result.kind !== "loaded") {
      state.value = { kind: result.kind === "missing" ? "missing" : "failed" };

      return;
    }

    state.value = { kind: "ready", customer: result.customer };
    events.statusRead(result.customer.id, result.customer.blocked);

    if (previousWrite !== null) {
      finishWrite(previousWrite, result.customer);
      previousWrite = null;
    }
  }

  function finishWrite(
    { command, acknowledged }: CustomerModerationWrite,
    current: CustomerDetails,
  ) {
    const matches =
      current.blocked === command.blocked &&
      (!command.blocked || current.blockReason === command.reason);

    // An idempotent response can describe a transition made by another administrator.
    if (acknowledged && matches) {
      const message = command.blocked
        ? USERS_MESSAGES.customerBlocked
        : USERS_MESSAGES.customerUnblocked;

      notice.show("info", message, props.noticeScope);
    } else {
      const message = matches
        ? "Карточка обновлена. Проверьте историю ограничений."
        : USERS_MESSAGES.customerBlockUnconfirmed;

      notice.show("warning", message, props.noticeScope);
    }

    if (current.blocked === command.blocked) {
      confirming.value = false;
      reason.value = "";
    }
  }

  function openConfirmation() {
    if (customer.value !== null && !saving.value) {
      confirming.value = true;
    }
  }

  function cancelConfirmation() {
    confirming.value = false;
    reason.value = "";
  }

  async function submit() {
    const current = customer.value;

    if (!canSubmit.value || current === null) {
      return;
    }

    const base = { kind: "customer-block", id: current.id } as const;
    const command = current.blocked
      ? { ...base, blocked: false as const }
      : { ...base, blocked: true as const, reason: reason.value.trim() };

    saving.value = true;
    notice.clear(props.noticeScope);
    const outcome = await sendUsersCommand(
      props.accessToken,
      command,
      controller.signal,
    );

    if (controller.signal.aborted) {
      return;
    }

    if (outcome.kind === "session-expired") {
      saving.value = false;
      events.sessionExpired();

      return;
    }

    if (outcome.kind === "rejected") {
      saving.value = false;
      notice.show("error", outcome.message, props.noticeScope);

      return;
    }

    previousWrite = { command, acknowledged: outcome.kind === "confirmed" };
    await load();
    saving.value = false;
  }

  onMounted(() => void load());
  onScopeDispose(() => controller.abort());

  return {
    state,
    customer,
    saving,
    confirming,
    reason,
    canSubmit,
    readError,
    load,
    submit,
    openConfirmation,
    cancelConfirmation,
  };
}
