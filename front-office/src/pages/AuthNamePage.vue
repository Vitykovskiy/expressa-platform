<template>
  <AuthScreen
    :state="authState"
    :is-loading="registration.pending.value"
    otp=""
    :resend-remaining-seconds="0"
    @update-name="updateName"
    @submit-name="submitName"
  />
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  customerRegistrationKey,
  customerRegistrationMessages,
} from "@/features/auth/customer-registration.context.constants";
import { routePaths } from "@/shared/config/customer-routes.constants";
import type { AuthState } from "@/entities/customer/model/customer.types";
import AuthScreen from "@/features/auth/AuthScreen.vue";
import { profileAuthDialogKey } from "@/features/auth/AuthDialog.constants";
import { getSafeAuthReturnTo } from "@/shared/lib/auth-return";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";

const route = useRoute();
const router = useRouter();
const inProfileDialog = inject(profileAuthDialogKey, false);
const registrationContext = inject(customerRegistrationKey);

if (registrationContext === undefined) {
  throw new Error(customerRegistrationMessages.notConfigured);
}

const registration = registrationContext;
const name = shallowRef("");
const { notify } = useCustomerNotifications();
let mounted = true;
const authState = computed<AuthState>(() => ({
  step: "register",
  name: name.value,
  phone: registration.phone.value,
  verified: true,
  errorMessage: "",
}));

watch([registration.accountId, registration.generation], () => {
  name.value = "";
});

onBeforeUnmount(() => {
  mounted = false;
});

function updateName(value: string): void {
  if (registration.pending.value) {
    return;
  }

  name.value = value;
}

async function submitName(): Promise<void> {
  if (registration.pending.value || name.value.trim() === "") {
    return;
  }

  const isCurrentOperation = registration.captureOperation();

  try {
    const saved = await registration.complete(name.value.trim());

    if (!mounted || !saved || !isCurrentOperation()) {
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
    if (mounted && isCurrentOperation()) {
      notify(
        getCustomerErrorMessage(error, customerRegistrationMessages.saveFailed),
      );
    }
  }
}
</script>
