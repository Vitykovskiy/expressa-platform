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
      :send-notice="sendNotice"
      :offers-existing-code="offersExistingCode"
      :sending="sending"
      :resend-seconds="resendSeconds"
      :can-send="canSend"
      :can-confirm="canConfirm"
      @phone-changed="setPhone"
      @code-changed="setCode"
      @send-requested="sendCode"
      @existing-code-requested="enterExistingCode"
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
import type { AuthPageProps } from "./AuthPage.types";

const props = defineProps<AuthPageProps>();
const entry = useTemplateRef<globalThis.HTMLElement>("entry");
let isPageActive = false;

const {
  step,
  visiblePhone,
  code,
  phoneInvalid,
  phoneError,
  sendNotice,
  offersExistingCode,
  pending,
  sending,
  resendSeconds,
  canSend,
  canConfirm,
  setPhone,
  setCode,
  rejectPhone,
  enterExistingCode,
  sendCode,
  confirmCode,
  changeNumber,
} = useAuthEntry();

const showPending = computed(() => props.sessionPending || pending.value);

async function focusActiveEntry() {
  await nextTick();

  // За время обновления DOM KeepAlive мог скрыть вход; фокус остаётся в рабочем разделе.
  if (!isPageActive || sending.value || entry.value === null) {
    return;
  }

  const hasPhoneFeedback =
    phoneError.value !== "" ||
    sendNotice.value !== null ||
    offersExistingCode.value;

  if (step.value === "phone" && hasPhoneFeedback) {
    entry.value.focus({ preventScroll: true });

    return;
  }

  const focusTarget = entry.value.querySelector("input") ?? entry.value;

  focusTarget.focus();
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
