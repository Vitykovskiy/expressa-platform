<template>
  <AuthScreen
    :state="authState"
    :is-loading="isLoading"
    :context-description="contextDescription"
    otp=""
    :resend-remaining-seconds="resendRemainingSeconds"
    @send-code="requestOtp"
    @update-phone="updatePhone"
  />
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { getSessionDependencies } from "@/entities/customer/model/session.store.dependencies";
import AuthScreen from "@/features/auth/AuthScreen.vue";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { profileAuthDialogKey } from "@/features/auth/AuthDialog.constants";
import { getSafeAuthReturnTo } from "@/shared/lib/auth-return";
import { authPhoneRoute } from "./AuthPhonePage.constants";
import type { AuthPhonePageState } from "./AuthPhonePage.types";

const route = useRoute();
const router = useRouter();
const sessionStore = useSessionStore();
const isProfileAuth = inject(profileAuthDialogKey, false);
const phone = shallowRef(sessionStore.pendingPhone ?? "");
const { notify } = useCustomerNotifications();
const isLoading = shallowRef(false);

if (route.query.reason === authPhoneRoute.expiredQuery) {
  notify("Срок действия кода истёк. Запросите новый код.");
}

let pageActive = true;
const now = shallowRef(getSessionDependencies().now());
const resendTimer = setInterval(
  () => (now.value = getSessionDependencies().now()),
  1000,
);
const contextDescription = computed(() => getContextDescription());
const resendRemainingSeconds = computed(() => {
  const cooldownUntil = sessionStore.otpCooldownUntil;

  if (cooldownUntil === null) {
    return 0;
  }

  return Math.max(0, Math.ceil((cooldownUntil - now.value) / 1000));
});

onBeforeUnmount(() => {
  pageActive = false;
  clearInterval(resendTimer);
});

const authState = computed<AuthPhonePageState>(() => ({
  errorMessage: "",
  name: "",
  phone: phone.value,
  step: "phone",
  verified: false,
}));

function updatePhone(value: string): void {
  phone.value = value;
}

async function requestOtp(): Promise<void> {
  if (isLoading.value || resendRemainingSeconds.value > 0) {
    return;
  }

  isLoading.value = true;
  const generation = sessionStore.generation;

  try {
    await sessionStore.requestOtp(phone.value);
    if (!pageActive || sessionStore.generation !== generation) {
      return;
    }

    const destination = { path: authPhoneRoute.code, query: returnToQuery() };

    if (isProfileAuth) {
      await router.replace(destination);
    } else {
      await router.push(destination);
    }
  } catch (error) {
    if (pageActive && sessionStore.generation === generation) {
      notify(
        getCustomerErrorMessage(
          error,
          "Не удалось отправить код. Попробуйте ещё раз.",
        ),
      );
    }
  } finally {
    isLoading.value = false;
  }
}

function returnToQuery(): { returnTo?: string } {
  const returnTo = route.query.returnTo;

  const safeReturnTo = getSafeAuthReturnTo(returnTo);

  return safeReturnTo === undefined ? {} : { returnTo: safeReturnTo };
}

function getContextDescription(): string | undefined {
  const returnTo = route.query.returnTo;
  const safeReturnTo = getSafeAuthReturnTo(returnTo);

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
