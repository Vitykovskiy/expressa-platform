<template>
  <AuthScreen
    :state="authState"
    :is-loading="isLoading"
    :can-resume-otp="canResumeOtp"
    :context-description="contextDescription"
    otp=""
    :resend-remaining-seconds="resendRemainingSeconds"
    @send-code="requestOtp"
    @update-phone="updatePhone"
  >
    <template v-if="isProfileAuth && showVersions" #footer>
      <p class="auth-app-version">Версия приложения {{ appVersion }}</p>
    </template>
  </AuthScreen>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useUpdateBlocker } from "@/shared/useUpdateBlocker";
import { useSessionStore } from "@/entities/customer/model/session.store";
import { sessionMessages } from "@/entities/customer/model/session.store.constants";
import AuthScreen from "@/features/auth/AuthScreen.vue";
import type { AuthState } from "@/features/auth/AuthForm.types";
import { isOtpRateLimited } from "@/features/auth/otp-request-error";
import { useOtpClock } from "@/features/auth/useOtpClock";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { profileAuthDialogKey } from "@/features/auth/AuthDialog.constants";
import {
  expiredOtpQueryReason,
  limitedOtpQueryReason,
  routePaths,
} from "@/shared/config/customer-routes.constants";
import {
  getSafeAuthReturnQuery,
  getSafeAuthReturnTo,
} from "@/shared/lib/auth-return";

const route = useRoute();
const router = useRouter();
const sessionStore = useSessionStore();
const isProfileAuth = inject(profileAuthDialogKey, false);
const appVersion = import.meta.env.APP_VERSION;
const showVersions = import.meta.env.VITE_APP_ENV !== "production";
const phone = shallowRef(sessionStore.pendingPhone ?? "");
const { notifyError } = useCustomerNotifications();
const isLoading = shallowRef(false);
const phoneMessage = shallowRef<string>();

useUpdateBlocker(() => phone.value !== "" || isLoading.value);

watch(
  () => route.query.reason,
  (reason) => {
    if (reason === expiredOtpQueryReason) {
      phoneMessage.value = sessionMessages.expiredOtpCode;
    } else if (reason === limitedOtpQueryReason) {
      phoneMessage.value = sessionMessages.otpRateLimited;
    } else {
      phoneMessage.value = undefined;
    }
  },
  { immediate: true },
);

let pageActive = true;
const { sampledAt, refreshClock } = useOtpClock();
const contextDescription = computed(getContextDescription);
const canResumeOtp = computed(() =>
  sessionStore.canEnterOtp(phone.value, sampledAt.value),
);
const resendRemainingSeconds = computed(() =>
  sessionStore.otpResendSeconds(phone.value, sampledAt.value),
);

onBeforeUnmount(() => {
  pageActive = false;
});

const authState = computed<AuthState>(() => ({
  name: "",
  phone: phone.value,
  step: "phone",
  errorMessage: phoneMessage.value,
}));

function updatePhone(value: string): void {
  phoneMessage.value = undefined;
  phone.value = value;
}

async function requestOtp(): Promise<void> {
  if (isLoading.value) {
    return;
  }

  refreshClock();
  const generation = sessionStore.generation;

  try {
    if (!canResumeOtp.value && resendRemainingSeconds.value > 0) {
      return;
    }

    isLoading.value = true;
    phoneMessage.value = undefined;
    await sessionStore.requestOtp(phone.value, "continue");
  } catch (error) {
    if (!pageActive || sessionStore.generation !== generation) {
      return;
    }

    if (!sessionStore.resumeOtp(phone.value)) {
      if (isOtpRateLimited(error)) {
        phoneMessage.value = sessionMessages.otpRateLimited;
      } else {
        notifyError(sessionMessages.requestOtp);
      }

      return;
    }
  } finally {
    isLoading.value = false;
  }

  if (pageActive && sessionStore.generation === generation) {
    await openCodePage();
  }
}

async function openCodePage(): Promise<void> {
  const destination = {
    path: routePaths.authCode,
    query: getSafeAuthReturnQuery(route.query.returnTo),
  };

  if (isProfileAuth) {
    await router.replace(destination);
  } else {
    await router.push(destination);
  }
}

function getContextDescription(): string | undefined {
  const safeReturnTo = getSafeAuthReturnTo(route.query.returnTo);

  if (safeReturnTo === undefined) {
    return undefined;
  }

  const path = new URL(safeReturnTo, window.location.origin).pathname;

  if (path === routePaths.orders || path.startsWith(`${routePaths.orders}/`)) {
    return "Подтвердите номер, чтобы посмотреть историю заказов.";
  }

  if (path === routePaths.cart) {
    return "Подтвердите номер, чтобы оформить заказ.";
  }

  return undefined;
}
</script>

<style scoped>
.auth-app-version {
  margin: 0;
  color: var(--customer-text-strong-on-brand);
  font-size: var(--customer-font-size-xs);
  line-height: var(--customer-line-height-label);
  text-align: center;
}
</style>
