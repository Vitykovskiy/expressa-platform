import {
  computed,
  onScopeDispose,
  readonly,
  shallowReactive,
  shallowRef,
  watch,
} from "vue";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { STAFF_SESSION_EXPIRED_MESSAGE } from "../../shared/ui/SourceToast/SourceToast.constants";
import { useSessionStore } from "../session/session.store";
import { requestOtp } from "./auth.api";
import {
  AUTH_MESSAGES,
  COOLDOWN_SECOND_MS,
  OTP_MAX_ATTEMPTS,
  OTP_PATTERN,
} from "./useAuthEntry.constants";
import type { LocallyIssuedCode } from "./useAuthEntry.types";
import {
  canMaskPhoneInput,
  displayPhone,
  normalizePhone,
} from "../../shared/ui/phone/phone";

export function useAuthEntry() {
  const session = useSessionStore();
  const notice = useOperationNoticeStore();
  const phone = shallowRef("");
  const requestedPhone = shallowRef("");
  const code = shallowRef("");
  const deliveryMessage = shallowRef("");
  const phoneInvalid = shallowRef(false);
  const codeInvalid = shallowRef(false);
  const actionError = shallowRef("");
  const pending = shallowRef(false);
  const activeOtpRequest = shallowRef<AbortController | null>(null);
  const retryDeadlines = shallowReactive(new Map<string, number>());
  const clockMs = shallowRef(Date.now());
  let cooldownTimer: ReturnType<typeof setInterval> | undefined;
  let locallyIssuedCode: LocallyIssuedCode | null = null;
  let disposed = false;
  // После попытки выхода прежний шаг входа больше не нужен.
  let hadStaffSession = false;

  const normalizedPhone = computed(() => normalizePhone(phone.value));
  const isPhoneEntry = computed(() => requestedPhone.value === "");
  const targetPhone = computed(() =>
    isPhoneEntry.value ? normalizedPhone.value : requestedPhone.value,
  );
  const resendSeconds = computed(() => {
    const deadline = retryDeadlines.get(targetPhone.value ?? "");

    return deadline === undefined
      ? 0
      : Math.max(0, Math.ceil((deadline - clockMs.value) / COOLDOWN_SECOND_MS));
  });
  const sending = computed(() => activeOtpRequest.value !== null);
  const busy = computed(() => pending.value || sending.value);
  const visiblePhone = computed(() =>
    isPhoneEntry.value ? phone.value : displayPhone(requestedPhone.value),
  );
  const phoneAccessError = computed(() => {
    const current = notice.current;

    return current?.scope === "auth-phone" ? current.message : "";
  });
  const verificationUncertain = computed(
    () => !isPhoneEntry.value && session.state.kind === "uncertain",
  );
  const entryError = computed(() => {
    if (isPhoneEntry.value) {
      if (phoneInvalid.value) {
        return AUTH_MESSAGES.invalidPhone;
      }

      return phoneAccessError.value || actionError.value;
    }

    if (codeInvalid.value) {
      return AUTH_MESSAGES.invalidCode;
    }

    return (
      actionError.value ||
      (verificationUncertain.value ? AUTH_MESSAGES.verifyUncertain : "")
    );
  });
  const canSend = computed(
    () =>
      !busy.value &&
      !verificationUncertain.value &&
      Boolean(targetPhone.value) &&
      resendSeconds.value === 0,
  );
  const canConfirm = computed(
    () =>
      !busy.value &&
      !isPhoneEntry.value &&
      !verificationUncertain.value &&
      session.state.kind !== "staff" &&
      OTP_PATTERN.test(code.value),
  );

  function reportError(message: string) {
    notice.show("error", message, "auth");
  }

  function setPhone(value: string) {
    if (value !== phone.value) {
      notice.clear("auth-phone");
      actionError.value = "";
    }

    phone.value = value;
    phoneInvalid.value = !canMaskPhoneInput(value);
  }

  function setCode(value: string) {
    code.value = value.replace(/\D/g, "").slice(0, 6);
    codeInvalid.value = false;
  }

  function updateCooldowns() {
    clockMs.value = Date.now();

    for (const [number, deadline] of retryDeadlines) {
      if (deadline <= clockMs.value) {
        retryDeadlines.delete(number);
      }
    }

    if (retryDeadlines.size === 0) {
      clearInterval(cooldownTimer);
      cooldownTimer = undefined;
    }
  }

  function imposeCooldown(number: string, seconds: number) {
    retryDeadlines.delete(number);
    updateCooldowns();

    if (seconds <= 0) {
      return;
    }

    const deadline = clockMs.value + seconds * COOLDOWN_SECOND_MS;

    retryDeadlines.set(number, deadline);
    cooldownTimer ??= setInterval(updateCooldowns, COOLDOWN_SECOND_MS);
  }

  async function sendCode() {
    const number = targetPhone.value;

    if (!number) {
      phoneInvalid.value = true;

      return;
    }

    if (!canSend.value) {
      return;
    }

    const controller = new AbortController();

    notice.clear("auth");
    notice.clear("auth-phone");
    actionError.value = "";
    codeInvalid.value = false;
    activeOtpRequest.value = controller;

    const intent = isPhoneEntry.value ? "continue" : "resend";
    const outcome = await requestOtp(number, intent, controller.signal);

    // После завершения scope ответ не должен менять ввод, ошибку или pending.
    if (disposed || activeOtpRequest.value !== controller) {
      return;
    }

    activeOtpRequest.value = null;

    switch (outcome.kind) {
      case "active":
        requestedPhone.value = number;
        if (!outcome.reused) {
          code.value = "";
        }

        if (outcome.delivery === "unconfirmed") {
          deliveryMessage.value = AUTH_MESSAGES.unconfirmed;
        } else if (outcome.delivery === "test") {
          deliveryMessage.value = outcome.reused
            ? AUTH_MESSAGES.reusedTest
            : AUTH_MESSAGES.test;
        } else {
          deliveryMessage.value = outcome.reused ? AUTH_MESSAGES.reused : "";
        }

        imposeCooldown(number, outcome.retryAfterSeconds);
        locallyIssuedCode = {
          rejectedAttempts: outcome.reused
            ? (locallyIssuedCode?.rejectedAttempts ?? 0)
            : 0,
          retryDeadline: retryDeadlines.get(number),
        };

        return;
      case "rate-limited":
        resetEntry();
        actionError.value = AUTH_MESSAGES.rateLimited;

        if (
          outcome.retryAfterSeconds !== null &&
          outcome.retryAfterSeconds > 0
        ) {
          imposeCooldown(number, outcome.retryAfterSeconds);
        }

        return;
      case "invalid-phone":
        resetEntry();
        phoneInvalid.value = true;

        return;
      case "unavailable":
        resetEntry();
        actionError.value = AUTH_MESSAGES.sendUncertain;

        return;
      case "uncertain":
        // Ответ мог потеряться после отправки. Сервер уточнит статус при повторе.
        requestedPhone.value = number;
        locallyIssuedCode = null;
        deliveryMessage.value = AUTH_MESSAGES.unconfirmed;

        return;
      case "cancelled":
        return;
      default:
        outcome satisfies never;

        return;
    }
  }

  function rejectCode() {
    const issuedCode = locallyIssuedCode;

    if (issuedCode !== null) {
      issuedCode.rejectedAttempts += 1;
    }

    if (issuedCode === null || issuedCode.rejectedAttempts < OTP_MAX_ATTEMPTS) {
      codeInvalid.value = true;

      return;
    }

    releaseCodeCooldown();
    resetEntry();
    actionError.value = AUTH_MESSAGES.codeExhausted;
  }

  async function confirmCode() {
    if (!canConfirm.value) {
      return;
    }

    notice.clear("auth");
    actionError.value = "";
    codeInvalid.value = false;
    pending.value = true;

    const outcome = await session.establish(requestedPhone.value, code.value);

    if (disposed) {
      return;
    }

    pending.value = false;

    switch (outcome.kind) {
      case "staff":
        retryDeadlines.delete(requestedPhone.value);

        return;
      case "denied":
        retryDeadlines.delete(requestedPhone.value);
        resetEntry();
        notice.show("error", AUTH_MESSAGES.accessDenied, "auth-phone");

        return;
      case "invalid-code":
        rejectCode();

        return;
      case "expired-code":
        resetEntry();
        actionError.value = AUTH_MESSAGES.codeExpired;

        return;
      case "unavailable":
        actionError.value = AUTH_MESSAGES.verifyUnavailable;

        return;
      case "uncertain":
        code.value = "";

        return;
      case "anonymous":
        resetEntry();
        reportError(STAFF_SESSION_EXPIRED_MESSAGE);

        return;
      case "cancelled":
        return;
      default:
        outcome satisfies never;

        return;
    }
  }

  function releaseCodeCooldown() {
    if (
      locallyIssuedCode !== null &&
      retryDeadlines.get(requestedPhone.value) ===
        locallyIssuedCode.retryDeadline
    ) {
      // Ограничение новой СМС не мешает снова открыть ввод действующего кода.
      retryDeadlines.delete(requestedPhone.value);
    }
  }

  function resetEntry() {
    deliveryMessage.value = "";
    code.value = "";
    requestedPhone.value = "";
    phoneInvalid.value = false;
    codeInvalid.value = false;
    actionError.value = "";
    locallyIssuedCode = null;
  }

  async function changeNumber() {
    if (busy.value) {
      return;
    }

    notice.clear("auth");

    if (session.state.kind !== "anonymous") {
      pending.value = true;
      const ended = await session.logout();

      if (disposed) {
        return;
      }

      pending.value = false;

      // Смена номера допустима только после подтверждённого logout204.
      if (!ended) {
        actionError.value = AUTH_MESSAGES.logoutFailure;

        return;
      }
    }

    releaseCodeCooldown();
    resetEntry();
  }

  watch(
    () => session.state.kind,
    (current) => {
      if (current === "staff") {
        hadStaffSession = true;
      } else if (
        hadStaffSession &&
        (current === "anonymous" || current === "uncertain")
      ) {
        hadStaffSession = false;
        phone.value = "";
        resetEntry();
      }
    },
    { immediate: true, flush: "sync" },
  );

  window.addEventListener("pageshow", updateCooldowns);
  document.addEventListener("visibilitychange", updateCooldowns);

  onScopeDispose(() => {
    window.removeEventListener("pageshow", updateCooldowns);
    document.removeEventListener("visibilitychange", updateCooldowns);
    disposed = true;
    activeOtpRequest.value?.abort();
    clearInterval(cooldownTimer);
  });

  return {
    isPhoneEntry,
    visiblePhone,
    code: readonly(code),
    deliveryMessage: readonly(deliveryMessage),
    phoneInvalid: readonly(phoneInvalid),
    codeInvalid: readonly(codeInvalid),
    phoneAccessError,
    entryError,
    verificationUncertain,
    pending: readonly(pending),
    sending,
    resendSeconds,
    canSend,
    canConfirm,
    setPhone,
    setCode,
    sendCode,
    confirmCode,
    changeNumber,
  };
}
