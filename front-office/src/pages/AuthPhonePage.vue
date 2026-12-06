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
    <template v-if="isProfileAuth" #footer>
      <p class="auth-app-version">Версия приложения {{ appVersion }}</p>
    </template>
  </AuthScreen>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { getSessionDependencies } from "@/entities/customer/model/session.store.dependencies";
import AuthScreen from "@/features/auth/AuthScreen.vue";
import type { AuthState } from "@/features/auth/AuthForm.types";
import { getOtpRequestErrorMessage } from "@/features/auth/otp-request-error";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { profileAuthDialogKey } from "@/features/auth/AuthDialog.constants";
import {
  expiredOtpQueryReason,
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
const phone = shallowRef(sessionStore.pendingPhone ?? "");
const { notify } = useCustomerNotifications();
const isLoading = shallowRef(false);

watch(
  () =>
    route.path === routePaths.authPhone &&
    route.query.reason === expiredOtpQueryReason,
  (isOtpExpired) => {
    if (isOtpExpired) {
      notify("Срок действия кода истёк. Запросите новый код.");
    }
  },
  { immediate: true },
);

let pageActive = true;
const now = shallowRef(getSessionDependencies().now());
const resendTimer = setInterval(
  () => (now.value = getSessionDependencies().now()),
  1000,
);
const contextDescription = computed(() => getContextDescription());
const canResumeOtp = computed(() =>
  sessionStore.hasUsableOtp(phone.value, now.value),
);
const resendRemainingSeconds = computed(() =>
  sessionStore.otpResendSeconds(phone.value, now.value),
);

onBeforeUnmount(() => {
  pageActive = false;
  clearInterval(resendTimer);
});

const authState = computed<AuthState>(() => ({
  name: "",
  phone: phone.value,
  step: "phone",
}));

function updatePhone(value: string): void {
  phone.value = value;
}

async function requestOtp(): Promise<void> {
  if (isLoading.value) {
    return;
  }

  now.value = getSessionDependencies().now();
  const generation = sessionStore.generation;

  try {
    if (!sessionStore.resumeOtp(phone.value)) {
      if (resendRemainingSeconds.value > 0) {
        return;
      }

      isLoading.value = true;
      await sessionStore.requestOtp(phone.value);
    }

    if (!pageActive || sessionStore.generation !== generation) {
      return;
    }

    await openCodePage();
  } catch (error) {
    if (pageActive && sessionStore.generation === generation) {
      notify(getOtpRequestErrorMessage(error));
    }
  } finally {
    isLoading.value = false;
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

  if (path === "/orders" || path.startsWith("/orders/")) {
    return "Подтвердите номер, чтобы посмотреть историю заказов.";
  }

  if (path === "/cart") {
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
