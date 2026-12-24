<template>
  <AuthScreen
    :state="authState"
    :is-loading="isLoading"
    :is-resending="isResending"
    :context-description="codeDescription"
    :otp="otp"
    :resend-remaining-seconds="resendRemainingSeconds"
    @back-to-phone="backToPhone"
    @send-code="resendOtp"
    @update-otp="updateOtp"
    @verify-otp="verifyOtp"
  />
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import {
  sessionErrorCodes,
  sessionMessages,
} from "@/entities/customer/model/session.store.constants";
import { ApiError } from "@/shared/api/client";
import {
  expiredOtpQueryReason,
  limitedOtpQueryReason,
  routePaths,
} from "@/shared/config/customer-routes.constants";
import AuthScreen from "@/features/auth/AuthScreen.vue";
import type { AuthState } from "@/features/auth/AuthForm.types";
import { isOtpRateLimited } from "@/features/auth/otp-request-error";
import { useOtpClock } from "@/features/auth/useOtpClock";
import { profileAuthDialogKey } from "@/features/auth/AuthDialog.constants";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import {
  getOtpCodeEntryRedirect,
  getSafeAuthReturnQuery,
  getSafeAuthReturnTo,
} from "@/shared/lib/auth-return";

const route = useRoute();
const router = useRouter();
const inProfileDialog = inject(profileAuthDialogKey, false);
const sessionStore = useSessionStore();
const { notifyError } = useCustomerNotifications();
const isLoading = shallowRef(false);
const isResending = shallowRef(false);
const otp = shallowRef("");
const codeError = shallowRef<"invalid" | "limited" | "resend">();
const { sampledAt, refreshClock } = useOtpClock();
let pageActive = true;

const codeDescription = computed(() => {
  const request = sessionStore.currentOtp;

  if (request?.delivery === "unconfirmed") {
    return sessionMessages.otpDeliveryUnconfirmed;
  }

  if (request?.delivery === "test") {
    return request.reused
      ? "Тестовый код уже доступен. Введите его для входа."
      : "Введите тестовый код для входа.";
  }

  if (request?.reused) {
    return `Код уже отправлен на ${sessionStore.pendingPhone}.`;
  }

  return undefined;
});
const resendRemainingSeconds = computed(() =>
  sessionStore.otpResendSeconds(
    sessionStore.pendingPhone ?? "",
    sampledAt.value,
  ),
);

onBeforeUnmount(() => {
  pageActive = false;
});

const entryRedirect = getOtpCodeEntryRedirect(
  sessionStore.otpExpiresAt,
  refreshClock(),
  route.query.returnTo,
  window.location.origin,
  sessionStore.otpDeliveryUnconfirmed,
);

if (entryRedirect !== null) {
  void router.replace(entryRedirect);
}

const codeMessage = computed(() => {
  if (codeError.value === "invalid") {
    return sessionMessages.invalidOtpCode;
  }

  if (codeError.value === "limited") {
    return "Подождите немного и попробуйте ещё раз.";
  }

  return codeError.value === "resend"
    ? sessionMessages.otpRateLimited
    : undefined;
});
const authState = computed<AuthState>(() => ({
  name: "",
  phone: sessionStore.pendingPhone ?? "",
  step: "otp",
  errorMessage: codeMessage.value,
  invalidCode: codeError.value === "invalid",
}));

function updateOtp(value: string): void {
  if (otp.value !== value) {
    codeError.value = undefined;
    otp.value = value;
  }
}

async function verifyOtp(code: string = otp.value): Promise<void> {
  if (isLoading.value || sessionStore.pendingPhone === null) {
    return;
  }

  isLoading.value = true;
  codeError.value = undefined;
  const generation = sessionStore.generation + 1;

  try {
    await sessionStore.verifyOtp(sessionStore.pendingPhone, code);
    if (!pageActive || sessionStore.generation !== generation) {
      return;
    }

    if (sessionStore.status !== "authenticated") {
      return;
    }

    if (sessionStore.needsCustomerRegistration) {
      await router.replace({
        path: routePaths.authName,
        query: getSafeAuthReturnQuery(route.query.returnTo),
      });

      return;
    }

    if (inProfileDialog) {
      router.back();
    } else {
      await router.replace(
        getSafeAuthReturnTo(route.query.returnTo) ?? routePaths.home,
      );
    }
  } catch (error) {
    if (pageActive && sessionStore.generation === generation) {
      if (sessionStore.currentOtp?.delivery === null) {
        await router.replace({
          path: routePaths.authPhone,
          query: {
            ...getSafeAuthReturnQuery(route.query.returnTo),
            reason: expiredOtpQueryReason,
          },
        });

        return;
      }

      if (
        error instanceof ApiError &&
        error.code === sessionErrorCodes.invalidOtpCode
      ) {
        codeError.value = "invalid";
      } else if (isOtpRateLimited(error)) {
        codeError.value = "limited";
      } else {
        notifyError(sessionStore.errorMessage ?? sessionMessages.verifyOtp);
      }
    }
  } finally {
    isLoading.value = false;
  }
}

async function resendOtp(): Promise<void> {
  if (
    isLoading.value ||
    sessionStore.pendingPhone === null ||
    resendRemainingSeconds.value > 0
  ) {
    return;
  }

  isLoading.value = true;
  isResending.value = true;
  codeError.value = undefined;
  const generation = sessionStore.generation;

  try {
    await sessionStore.requestOtp(sessionStore.pendingPhone, "resend");
    if (!pageActive || sessionStore.generation !== generation) {
      return;
    }

    if (!sessionStore.currentOtp?.reused) {
      otp.value = "";
    }

    refreshClock();
  } catch (error) {
    if (!pageActive || sessionStore.generation !== generation) {
      return;
    }

    const limited = isOtpRateLimited(error);

    if (sessionStore.currentOtp?.delivery == null) {
      await router.replace({
        path: routePaths.authPhone,
        query: {
          ...getSafeAuthReturnQuery(route.query.returnTo),
          reason: limited ? limitedOtpQueryReason : undefined,
        },
      });
    } else if (limited) {
      codeError.value = "resend";
    }

    if (!limited && sessionStore.generation === generation) {
      notifyError(sessionMessages.requestOtp);
    }
  } finally {
    isLoading.value = false;
    isResending.value = false;
  }
}

function backToPhone(): void {
  void router.replace({
    path: routePaths.authPhone,
    query: getSafeAuthReturnQuery(route.query.returnTo),
  });
}
</script>
