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
import type { AuthStep } from "./useAuthEntry.types";
import {
  canMaskPhoneInput,
  displayPhone,
  normalizePhone,
} from "../../shared/ui/phone/phone";

export function useAuthEntry() {
  const session = useSessionStore();
  const notice = useOperationNoticeStore();
  const step = shallowRef<AuthStep>("phone");
  const phone = shallowRef("");
  const requestedPhone = shallowRef("");
  const code = shallowRef("");
  const phoneInvalid = shallowRef(false);
  const pending = shallowRef(false);
  const sending = shallowRef(false);
  const retryDeadlines = shallowReactive(new Map<string, number>());
  const clockMs = shallowRef(Date.now());
  let cooldownTimer: ReturnType<typeof setInterval> | undefined;
  let rejectedAttempts = 0;
  let issuedRetryDeadline: number | undefined;
  let activeOtpRequest: AbortController | null = null;
  let disposed = false;
  // После попытки выхода прежний шаг входа больше не нужен.
  let hadStaffSession = false;

  const normalizedPhone = computed(() => normalizePhone(phone.value));
  const targetPhone = computed(() =>
    step.value === "phone" ? normalizedPhone.value : requestedPhone.value,
  );
  const resendSeconds = computed(() => {
    const deadline = retryDeadlines.get(targetPhone.value ?? "");

    return deadline === undefined
      ? 0
      : Math.max(0, Math.ceil((deadline - clockMs.value) / COOLDOWN_SECOND_MS));
  });
  const busy = computed(() => pending.value || sending.value);
  const visiblePhone = computed(() =>
    step.value === "phone" || requestedPhone.value === ""
      ? phone.value
      : displayPhone(requestedPhone.value),
  );
  const phoneError = computed(() => {
    const current = notice.current;

    return current?.scope === "auth-phone" ? current.message : "";
  });
  const canSend = computed(
    () =>
      !busy.value && Boolean(targetPhone.value) && resendSeconds.value === 0,
  );
  const canConfirm = computed(
    () =>
      !busy.value &&
      (step.value === "otp" || step.value === "invalid-code") &&
      session.state.kind !== "staff" &&
      OTP_PATTERN.test(code.value),
  );

  function reportError(message: string) {
    notice.show("error", message, "auth");
  }

  function reportSendError(message: string) {
    notice.show(
      "error",
      message,
      step.value === "phone" ? "auth-phone" : "auth",
    );
  }

  function setPhone(value: string) {
    if (value !== phone.value) {
      notice.clear("auth-phone");
    }

    phone.value = value;
    phoneInvalid.value = !canMaskPhoneInput(value);
  }

  function setCode(value: string) {
    code.value = value.replace(/\D/g, "").slice(0, 6);

    if (step.value === "invalid-code") {
      step.value = "otp";
    }
  }

  function rejectPhone() {
    if (normalizedPhone.value === null) {
      phoneInvalid.value = true;
    }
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
    updateCooldowns();

    if (seconds <= 0) {
      return;
    }

    const deadline = clockMs.value + seconds * COOLDOWN_SECOND_MS;

    retryDeadlines.set(
      number,
      Math.max(retryDeadlines.get(number) ?? 0, deadline),
    );
    cooldownTimer ??= setInterval(updateCooldowns, COOLDOWN_SECOND_MS);
  }

  async function sendCode() {
    const number = targetPhone.value;

    if (!number) {
      rejectPhone();

      return;
    }

    if (!canSend.value || step.value === "uncertain") {
      return;
    }

    const controller = new AbortController();

    notice.clear("auth");
    notice.clear("auth-phone");
    activeOtpRequest = controller;
    sending.value = true;

    const outcome = await requestOtp(number, controller.signal);

    // После завершения scope ответ не должен менять ввод, ошибку или pending.
    if (disposed || activeOtpRequest !== controller) {
      return;
    }

    activeOtpRequest = null;
    sending.value = false;

    switch (outcome.kind) {
      case "sent":
        requestedPhone.value = number;
        code.value = "";
        step.value = "otp";
        imposeCooldown(number, outcome.retryAfterSeconds);
        issuedRetryDeadline = retryDeadlines.get(number);
        rejectedAttempts = 0;

        return;
      case "rate-limited":
        if (outcome.retryAfterSeconds !== null) {
          imposeCooldown(number, outcome.retryAfterSeconds);
        }

        reportSendError(AUTH_MESSAGES.cooldown);

        return;
      case "invalid-phone":
        phoneInvalid.value = true;
        step.value = "phone";

        return;
      case "unavailable":
        reportSendError(AUTH_MESSAGES.sendUnavailable);

        return;
      case "uncertain":
        reportSendError(AUTH_MESSAGES.sendUncertain);

        return;
      case "cancelled":
        return;
      default:
        outcome satisfies never;

        return;
    }
  }

  function rejectCode() {
    rejectedAttempts += 1;

    if (rejectedAttempts < OTP_MAX_ATTEMPTS) {
      step.value = "invalid-code";

      return;
    }

    const number = requestedPhone.value;

    // Снимаем ожидание выдачи этого кода, сохраняя более поздний Retry-After.
    if (retryDeadlines.get(number) === issuedRetryDeadline) {
      retryDeadlines.delete(number);
    }

    code.value = "";
    step.value = "exhausted";
  }

  async function confirmCode() {
    if (!canConfirm.value) {
      return;
    }

    notice.clear("auth");

    if (step.value === "invalid-code") {
      step.value = "otp";
    }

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
        code.value = "";
        step.value = "expired";

        return;
      case "unavailable":
        reportError(AUTH_MESSAGES.verifyUnavailable);

        return;
      case "uncertain":
        step.value = "uncertain";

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

  function resetEntry() {
    step.value = "phone";
    code.value = "";
    requestedPhone.value = "";
    phoneInvalid.value = false;
    rejectedAttempts = 0;
    issuedRetryDeadline = undefined;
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
        reportError(AUTH_MESSAGES.logoutFailure);

        return;
      }
    }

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

  onScopeDispose(() => {
    disposed = true;
    activeOtpRequest?.abort();
    clearInterval(cooldownTimer);
    session.invalidate();
  });

  return {
    step: readonly(step),
    visiblePhone,
    code: readonly(code),
    phoneInvalid: readonly(phoneInvalid),
    phoneError,
    pending: readonly(pending),
    sending: readonly(sending),
    resendSeconds,
    canSend,
    canConfirm,
    setPhone,
    setCode,
    rejectPhone,
    sendCode,
    confirmCode,
    changeNumber,
  };
}
