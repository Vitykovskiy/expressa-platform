<template>
  <form
    v-if="props.state.step === 'phone'"
    class="auth-form"
    @submit.prevent="sendCode"
  >
    <ui-text-field
      id="auth-phone"
      :aria-describedby="messageId"
      autocomplete="tel"
      aria-label="Номер телефона"
      autofocus
      base-color="var(--customer-border)"
      bg-color="var(--customer-color-surface-subtle)"
      color="var(--customer-text)"
      hide-details
      inputmode="tel"
      placeholder="+7 (___) ___-__-__"
      variant="outlined"
      class="auth-form__field"
      :readonly="isLoading"
      :model-value="props.state.phone"
      @update:model-value="updatePhone"
    >
      <template #prepend-inner>
        <Phone class="auth-form__field-icon" aria-hidden="true" />
      </template>
    </ui-text-field>
    <p v-if="messageId" :id="messageId" class="auth-form__message" role="alert">
      {{ props.state.errorMessage }}
    </p>
    <ui-btn
      block
      class="auth-form__primary-button auth-form__send-button"
      color="surface"
      :class="{ 'auth-form__phone-button--waiting': phoneActionWaiting }"
      :disabled="!canSendCode || isLoading"
      :loading="isLoading"
      size="x-large"
      type="submit"
      @pointerdown="keepPhoneFocus"
    >
      <LoaderCircle
        v-if="isLoading"
        class="auth-form__send-spinner"
        aria-hidden="true"
      />
      {{ phoneActionLabel }}
    </ui-btn>
  </form>

  <form
    v-else-if="props.state.step === 'otp'"
    class="auth-form auth-form--otp"
    @submit.prevent="verifyOtp"
  >
    <ui-text-field
      id="auth-otp"
      autocomplete="one-time-code"
      :aria-invalid="props.state.invalidCode || undefined"
      :aria-describedby="messageId"
      aria-label="Шестизначный код из сообщения"
      autofocus
      base-color="var(--customer-border)"
      bg-color="var(--customer-color-surface-subtle)"
      color="var(--customer-text)"
      hide-details
      inputmode="numeric"
      maxlength="6"
      placeholder="000000"
      variant="outlined"
      class="auth-form__field"
      :disabled="isLoading"
      :model-value="props.otp"
      @update:model-value="updateOtp"
    />
    <p v-if="messageId" :id="messageId" class="auth-form__message" role="alert">
      {{ props.state.errorMessage }}
    </p>
    <ui-btn
      block
      class="auth-form__primary-button"
      color="surface"
      :disabled="!canVerifyOtp || isLoading"
      :loading="isLoading && !props.isResending"
      size="x-large"
      type="submit"
    >
      Подтвердить
    </ui-btn>
    <div class="auth-form__resend">
      <ui-btn
        block
        class="auth-form__resend-button"
        :class="{
          'auth-form__resend-button--waiting': props.resendRemainingSeconds > 0,
        }"
        :disabled="isLoading || props.resendRemainingSeconds > 0"
        :loading="props.isResending"
        @click="resendCode"
      >
        <LoaderCircle
          v-if="props.isResending"
          class="auth-form__send-spinner"
          aria-hidden="true"
        />
        {{ resendActionLabel }}
      </ui-btn>
    </div>
    <ui-btn
      class="auth-form__ghost-button"
      :disabled="isLoading"
      variant="text"
      @click="emit('backToPhone')"
    >
      <ArrowLeft aria-hidden="true" :size="14" :stroke-width="2.5" />
      Изменить номер
    </ui-btn>
  </form>

  <form
    v-else-if="props.state.step === 'register'"
    class="auth-form"
    @submit.prevent="submitName"
  >
    <ui-text-field
      id="auth-name"
      :aria-describedby="messageId"
      autocomplete="name"
      aria-label="Ваше имя"
      autofocus
      base-color="var(--customer-border)"
      bg-color="var(--customer-color-surface-subtle)"
      color="var(--customer-text)"
      hide-details
      placeholder="Ваше имя"
      variant="outlined"
      class="auth-form__field"
      :disabled="isLoading"
      :model-value="props.state.name"
      @update:model-value="updateName"
    >
      <template #prepend-inner>
        <UserRound class="auth-form__field-icon" aria-hidden="true" />
      </template>
    </ui-text-field>
    <p v-if="messageId" :id="messageId" class="auth-form__message" role="alert">
      {{ props.state.errorMessage }}
    </p>
    <ui-btn
      block
      class="auth-form__primary-button"
      color="surface"
      :disabled="!canSubmitName || isLoading"
      :loading="isLoading"
      size="x-large"
      type="submit"
    >
      Продолжить
    </ui-btn>
  </form>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { ArrowLeft, LoaderCircle, Phone, UserRound } from "lucide-vue-next";
import { normalizeOtpPhone } from "@/shared/lib/otp-phone";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiTextField from "@/shared/ui/customer/text-field/UiTextField.vue";
import { authFormLimits } from "./AuthForm.constants";
import type { AuthFormEmits, AuthFormProps } from "./AuthForm.types";

const props = defineProps<AuthFormProps>();
const emit = defineEmits<AuthFormEmits>();
const messageId = computed(() =>
  props.state.errorMessage ? `auth-${props.state.step}-message` : undefined,
);

watch(
  () => props.state.invalidCode,
  (invalid) => {
    if (!invalid) {
      return;
    }

    const input = document.getElementById("auth-otp");

    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
  },
  { flush: "post" },
);

const phoneActionWaiting = computed(
  () => !props.canResumeOtp && props.resendRemainingSeconds > 0,
);
const canSendCode = computed(
  () =>
    normalizeOtpPhone(props.state.phone) !== null && !phoneActionWaiting.value,
);
const resendWait = computed(() => {
  const minutes = Math.floor(props.resendRemainingSeconds / 60);
  const seconds = props.resendRemainingSeconds % 60;

  if (!minutes) {
    return `${seconds}\u00a0с`;
  }

  return seconds
    ? `${minutes}\u00a0мин ${seconds}\u00a0с`
    : `${minutes}\u00a0мин`;
});
const phoneActionLabel = computed(() => {
  if (isLoading.value) {
    return "Отправляем…";
  }

  if (props.canResumeOtp) {
    return "Ввести код";
  }

  if (phoneActionWaiting.value) {
    return `Запросить код через ${resendWait.value}`;
  }

  return "Получить код";
});
const resendActionLabel = computed(() => {
  if (props.isResending) {
    return "Отправляем…";
  }

  if (props.resendRemainingSeconds > 0) {
    return `Повтор через ${resendWait.value}`;
  }

  return "Отправить код ещё раз";
});
const canVerifyOtp = computed(
  () => props.otp.length === authFormLimits.otpLength,
);
const canSubmitName = computed(() => props.state.name.trim() !== "");
const isLoading = computed(() => props.isLoading ?? false);

function updatePhone(phone: string) {
  if (!isLoading.value) {
    emit("updatePhone", formatPhone(phone));
  }
}

function updateOtp(value: string) {
  emit("updateOtp", value.replace(/\D/g, ""));
}

function formatPhone(value: string): string {
  const normalized = normalizeOtpPhone(value);
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const number = normalized?.slice(2) ?? digits.replace(/^[78]/, "");

  if (number.length === 0) {
    return "";
  }

  if (number.length <= 3) {
    return `+7 (${number}`;
  }

  if (number.length <= 6) {
    return `+7 (${number.slice(0, 3)}) ${number.slice(3)}`;
  }

  if (number.length <= 8) {
    return `+7 (${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
  }

  return `+7 (${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6, 8)}-${number.slice(8, 10)}`;
}

function updateName(name: string) {
  if (!isLoading.value) {
    emit("updateName", name);
  }
}

function keepPhoneFocus(event: PointerEvent): void {
  if (document.activeElement?.id === "auth-phone") {
    event.preventDefault();
  }
}

function sendCode() {
  if (canSendCode.value && !isLoading.value) {
    emit("sendCode");
  }
}

function resendCode() {
  if (isLoading.value || props.resendRemainingSeconds > 0) {
    return;
  }

  emit("sendCode");
}

function verifyOtp() {
  if (canVerifyOtp.value && !isLoading.value) {
    emit("verifyOtp", props.otp);
  }
}

function submitName() {
  if (canSubmitName.value && !isLoading.value) {
    emit("submitName");
  }
}
</script>

<style scoped lang="scss">
.auth-form {
  display: flex;
  flex-direction: column;
  width: 100%;
  gap: var(--customer-space-6);
}

.auth-form__message {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--customer-text);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
  text-align: center;
  text-wrap: balance;
}
.auth-form__field-icon {
  width: 1.0625rem;
  height: 1.0625rem;
  color: var(--customer-color-text-muted-on-brand);
}

.auth-form__primary-button {
  min-height: var(--customer-size-control-xl);
  border-radius: var(--customer-radius-sm);
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-black);
}

.auth-form__send-button,
.auth-form__resend-button {
  gap: var(--customer-space-3);
}

.auth-form__send-button[aria-busy="true"]:disabled,
.auth-form__resend-button[aria-busy="true"]:disabled {
  opacity: 1;
}

.auth-form__send-spinner {
  flex: none;
  width: 1em;
  height: 1em;
  animation: auth-form-rotate 0.8s linear infinite;
}

@keyframes auth-form-rotate {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .auth-form__send-spinner {
    animation: none;
  }
}

.auth-form__ghost-button {
  align-self: center;
  gap: var(--customer-space-3);
  color: var(--customer-color-white-55);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
}

.auth-form__ghost-button.auth-form__ghost-button {
  /* Увеличиваем общую компактную высоту текстовой кнопки для удобного нажатия. */
  min-height: 2.75rem;
}

.auth-form__resend {
  display: flex;
  justify-content: center;
  min-height: 2.75rem;
}

.auth-form__resend-button {
  min-width: 0;
  padding-inline: var(--customer-space-5);
  color: var(--customer-text);
  box-shadow: inset 0 0 0 1px var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
}

.auth-form__phone-button--waiting:disabled,
.auth-form__resend-button--waiting:disabled {
  color: var(--customer-color-text-muted-on-brand);
  background: var(--customer-surface-muted-on-brand);
  box-shadow: none;
  opacity: 1;
}

.auth-form__field :deep(input),
.auth-form__field :deep(input::placeholder) {
  font-size: var(--customer-font-size-lg);
}

@mixin compact-otp {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--customer-space-3);
  .auth-form__field,
  .auth-form__primary-button {
    grid-column: 1 / -1;
  }
  .auth-form__message {
    line-height: var(--customer-line-height-label);
  }
  .auth-form__ghost-button {
    min-width: 0;
    padding-inline: var(--customer-space-5);
    white-space: normal;
  }
}

/* Мобильная клавиатура может менять только VisualViewport. */
.auth-dialog--compact .auth-form--otp {
  @include compact-otp;
}
@media (max-height: 32rem) {
  .auth-form--otp {
    @include compact-otp;
  }
}
</style>
