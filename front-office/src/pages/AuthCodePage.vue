<template>
  <AuthScreen
    :state="authState"
    :is-loading="isLoading"
    :is-resending="isResending"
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
import { routePaths } from "@/shared/config/customer-routes.constants";
import { getSessionDependencies } from "@/entities/customer/model/session.store.dependencies";
import AuthScreen from "@/features/auth/AuthScreen.vue";
import { profileAuthDialogKey } from "@/features/auth/AuthDialog.constants";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { getSafeAuthReturnTo } from "@/shared/lib/auth-return";
import { authCodeRoute } from "./AuthCodePage.constants";
import type { AuthCodePageState } from "./AuthCodePage.types";

const route = useRoute();
const router = useRouter();
const inProfileDialog = inject(profileAuthDialogKey, false);
const sessionStore = useSessionStore();
const { notify } = useCustomerNotifications();
const isLoading = shallowRef(false);
const isResending = shallowRef(false);
const otp = shallowRef("");
const now = shallowRef(getSessionDependencies().now());
let pageActive = true;
const resendTimer = setInterval(
  () => (now.value = getSessionDependencies().now()),
  1000,
);
const resendRemainingSeconds = computed(() => {
  const cooldownUntil = sessionStore.otpCooldownUntil;

  if (cooldownUntil !== null) {
    return Math.max(0, Math.ceil((cooldownUntil - now.value) / 1000));
  }

  const metadata = sessionStore.otpRequestMetadata;
  const requestedAt = sessionStore.otpRequestedAt;

  if (metadata === null || requestedAt === null) {
    return 0;
  }

  return Math.max(
    0,
    Math.ceil(
      (requestedAt + metadata.retryAfterSeconds * 1000 - now.value) / 1000,
    ),
  );
});

onBeforeUnmount(() => {
  pageActive = false;
  clearInterval(resendTimer);
});

if (!hasActiveOtpRequest()) {
  void router.replace({
    path: authCodeRoute.phone,
    query: {
      ...returnToQuery(),
      reason: authCodeRoute.expiredQuery,
    },
  });
}

const authState = computed<AuthCodePageState>(() => ({
  errorMessage: "",
  name: "",
  phone: sessionStore.pendingPhone ?? "",
  step: "otp",
  verified: false,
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
        query: returnToQuery(),
      });

      return;
    }

    if (inProfileDialog) {
      router.back();
    } else {
      await router.replace(returnTo());
    }
  } catch (error) {
    if (pageActive && sessionStore.generation === generation) {
      notify(
        getCustomerErrorMessage(
          error,
          "Не удалось проверить код. Попробуйте ещё раз.",
        ),
      );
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
    await sessionStore.requestOtp(sessionStore.pendingPhone);
    if (!pageActive || sessionStore.generation !== generation) {
      return;
    }

    otp.value = "";
    now.value = getSessionDependencies().now();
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
    isResending.value = false;
  }
}

function backToPhone(): void {
  void router.replace({ path: authCodeRoute.phone, query: returnToQuery() });
}

function returnTo(): string {
  const returnTo = route.query.returnTo;

  return getSafeAuthReturnTo(returnTo) ?? authCodeRoute.defaultReturnTo;
}

function returnToQuery(): { returnTo?: string } {
  const returnTo = route.query.returnTo;

  const safeReturnTo = getSafeAuthReturnTo(returnTo);

  return safeReturnTo === undefined ? {} : { returnTo: safeReturnTo };
}

function hasActiveOtpRequest(): boolean {
  return (
    sessionStore.pendingPhone !== null &&
    sessionStore.otpExpiresAt !== null &&
    getSessionDependencies().now() < sessionStore.otpExpiresAt
  );
}
</script>
