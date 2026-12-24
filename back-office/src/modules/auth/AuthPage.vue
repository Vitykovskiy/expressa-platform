<template>
  <main ref="entry" class="auth-page" tabindex="-1">
    <AuthPending v-if="showPending" />
    <AuthCard
      v-else
      :is-phone-entry="isPhoneEntry"
      :phone="visiblePhone"
      :code="code"
      :delivery-message="deliveryMessage"
      :phone-invalid="phoneInvalid"
      :code-invalid="codeInvalid"
      :entry-error="entryError"
      :verification-uncertain="verificationUncertain"
      :sending="sending"
      :resend-seconds="resendSeconds"
      :can-send="canSend"
      :can-confirm="canConfirm"
      @phone-changed="setPhone"
      @code-changed="setCode"
      @send-requested="sendCode"
      @confirm-requested="confirmCode"
      @change-number-requested="changeNumber"
    />
  </main>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  onDeactivated,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { useUpdateBlocker } from "../../shared/useUpdateBlocker";
import AuthCard from "./components/AuthCard.vue";
import AuthPending from "./components/AuthPending.vue";
import { useAuthEntry } from "./useAuthEntry";
import type { AuthPageProps } from "./AuthPage.types";

const props = defineProps<AuthPageProps>();
const entry = useTemplateRef<globalThis.HTMLElement>("entry");
const isPageActive = shallowRef(false);

const {
  isPhoneEntry,
  visiblePhone,
  code,
  deliveryMessage,
  phoneInvalid,
  codeInvalid,
  phoneAccessError,
  entryError,
  verificationUncertain,
  pending,
  sending,
  resendSeconds,
  canSend,
  canConfirm,
  setPhone,
  setCode,
  sendCode,
  confirmCode,
  changeNumber,
} = useAuthEntry();

useUpdateBlocker(
  () =>
    isPageActive.value &&
    (sending.value ||
      pending.value ||
      !isPhoneEntry.value ||
      visiblePhone.value !== ""),
);

const showPending = computed(() => props.sessionPending || pending.value);

async function focusActiveEntry() {
  await nextTick();

  // За время обновления DOM KeepAlive мог скрыть вход; фокус остаётся в рабочем разделе.
  if (!isPageActive.value || sending.value || entry.value === null) {
    return;
  }

  if (entryError.value || verificationUncertain.value) {
    entry.value.focus({ preventScroll: true });

    return;
  }

  const focusTarget = entry.value.querySelector("input") ?? entry.value;

  focusTarget.focus();
}

onActivated(() => {
  isPageActive.value = true;
  void focusActiveEntry();
});

onDeactivated(() => {
  isPageActive.value = false;
});

watch(
  [showPending, isPhoneEntry, phoneAccessError, sending],
  focusActiveEntry,
  {
    flush: "post",
  },
);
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
