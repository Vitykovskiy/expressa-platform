<template>
  <main ref="entry" class="auth-page" tabindex="-1">
    <AuthPending v-if="showPending" />
    <AuthCard
      v-else
      :step="step"
      :phone="visiblePhone"
      :code="code"
      :phone-invalid="phoneInvalid"
      :phone-error="phoneError"
      :sending="sending"
      :resend-seconds="resendSeconds"
      :can-send="canSend"
      :can-confirm="canConfirm"
      @phone-changed="setPhone"
      @code-changed="setCode"
      @send-requested="sendCode"
      @confirm-requested="confirmCode"
      @change-number-requested="changeNumber"
      @invalid-phone-submitted="rejectPhone"
    />
  </main>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  onDeactivated,
  useTemplateRef,
  watch,
} from "vue";
import AuthCard from "./components/AuthCard.vue";
import AuthPending from "./components/AuthPending.vue";
import { useAuthEntry } from "./useAuthEntry";
import type { AuthPageElement, AuthPageProps } from "./AuthPage.types";

const props = defineProps<AuthPageProps>();
const entry = useTemplateRef<AuthPageElement>("entry");
let isPageActive = false;

const {
  step,
  phone,
  shownPhone,
  code,
  phoneInvalid,
  phoneError,
  pending,
  sending,
  resendSeconds,
  canSend,
  canConfirm,
  setPhone,
  setCode,
  rejectPhone,
  sendCode,
  confirmCode,
  changeNumber,
} = useAuthEntry();

const showPending = computed(() => props.sessionPending || pending.value);
const visiblePhone = computed(() =>
  step.value === "phone" ? phone.value : shownPhone.value,
);

async function focusActiveEntry() {
  await nextTick();

  // За время обновления DOM KeepAlive мог скрыть вход; фокус остаётся в рабочем разделе.
  if (!isPageActive || sending.value || entry.value === null) {
    return;
  }

  if (step.value === "phone" && phoneError.value !== "") {
    entry.value.focus({ preventScroll: true });

    return;
  }

  const input = entry.value.querySelector("input");

  if (input !== null) {
    input.focus();

    return;
  }

  entry.value.focus();
}

onActivated(() => {
  isPageActive = true;
  void focusActiveEntry();
});

onDeactivated(() => {
  isPageActive = false;
});

watch([showPending, step, phoneError, sending], focusActiveEntry, {
  flush: "post",
});
</script>

<style scoped>
.auth-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100dvh;
  padding: 24px;
  background: var(--color-background);
}
</style>
