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
    @update-otp="otp = $event"
    @verify-otp="verifyOtp"
  />
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { sessionMessages } from "@/entities/customer/model/session.store.constants";
import {
  expiredOtpQueryReason,
  routePaths,
} from "@/shared/config/customer-routes.constants";
import AuthScreen from "@/features/auth/AuthScreen.vue";
import type { AuthState } from "@/features/auth/AuthForm.types";
import { getOtpRequestErrorMessage } from "@/features/auth/otp-request-error";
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
const { notify } = useCustomerNotifications();
const isLoading = shallowRef(false);
const isResending = shallowRef(false);
const otp = shallowRef("");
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

const authState = computed<AuthState>(() => ({
  name: "",
  phone: sessionStore.pendingPhone ?? "",
  step: "otp",
}));

async function verifyOtp(code: string = otp.value): Promise<void> {
  if (isLoading.value || sessionStore.pendingPhone === null) {
    return;
  }

  isLoading.value = true;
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
  } catch {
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

      notify(sessionStore.errorMessage ?? sessionMessages.verifyOtp);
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
    if (pageActive && sessionStore.generation === generation) {
      if (sessionStore.currentOtp?.delivery == null) {
        await router.replace({
          path: routePaths.authPhone,
          query: getSafeAuthReturnQuery(route.query.returnTo),
        });
      }

      notify(getOtpRequestErrorMessage(error));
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
