<template>
  <section class="auth-card" aria-labelledby="auth-title">
    <p class="brand">{{ ADMIN_APP_NAME }}</p>
    <h1 id="auth-title" class="title">
      {{ isPhoneEntry ? "Вход для сотрудников" : "Подтверждение входа" }}
    </h1>
    <form class="entry-form" novalidate @submit.prevent="submitEntry">
      <template v-if="isPhoneEntry">
        <label class="field-label" for="auth-phone">Телефон</label>
        <div class="phone-field">
          <input
            id="auth-phone"
            class="auth-input phone-input"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            placeholder="+7 900 000-00-00"
            :value="phone"
            :readonly="sending"
            :aria-invalid="phoneInvalid"
            :aria-describedby="phoneDescription"
            @input="emitPhoneChange"
            @beforeinput="handlePhoneDeletion"
            @keydown.enter.prevent="submitEntry"
          />
          <img class="phone-icon" :src="phoneIcon" alt="" />
        </div>
      </template>
      <template v-else>
        <p id="code-delivery" class="sent-copy" role="status">
          <template v-if="deliveryMessage"
            >{{ deliveryMessage }}<br
          /></template>
          {{ phone }}
        </p>
        <div class="otp-field">
          <label class="field-label" for="auth-code">Код из сообщения</label>
          <input
            id="auth-code"
            class="auth-input otp-input"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            placeholder="• • • • • •"
            :value="code"
            :readonly="sending || verificationUncertain"
            :aria-invalid="codeInvalid"
            :aria-describedby="
              entryError ? 'code-delivery entry-error' : 'code-delivery'
            "
            @input="emitCodeChange"
          />
        </div>
      </template>
      <p
        v-if="entryError"
        id="entry-error"
        class="request-feedback inline-error"
        role="alert"
      >
        <img :src="errorIcon" alt="" />
        <span>{{ entryError }}</span>
      </p>
      <p v-if="showCooldown" id="resend-wait" class="request-feedback">
        Повторная отправка через {{ resendWait }}
      </p>
      <template v-if="isPhoneEntry">
        <button
          class="auth-button primary"
          :class="{ sending }"
          type="submit"
          :disabled="!canSend"
          :aria-describedby="showCooldown ? 'resend-wait' : undefined"
        >
          {{ sending ? "Отправляем…" : "Отправить код" }}
        </button>
        <p v-if="showPhoneHelp" id="phone-help" class="phone-help">
          Используйте номер, зарегистрированный <br />администратором
        </p>
      </template>
      <button
        v-else-if="verificationUncertain"
        class="auth-button primary"
        type="button"
        @click="emit('changeNumberRequested')"
      >
        Начать заново
      </button>
      <template v-else>
        <button
          class="auth-button primary"
          type="submit"
          :disabled="!canConfirm"
        >
          Подтвердить
        </button>
        <button
          class="auth-button resend"
          :class="{ sending }"
          type="button"
          :disabled="!canSend"
          :aria-describedby="showCooldown ? 'resend-wait' : undefined"
          @click="emit('sendRequested')"
        >
          {{ sending ? "Отправляем…" : "Отправить код ещё раз" }}
        </button>
        <button
          class="auth-button ghost change-number"
          type="button"
          :disabled="sending"
          @click="emit('changeNumberRequested')"
        >
          <img :src="arrowIcon" alt="" />
          Изменить номер
        </button>
      </template>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ADMIN_APP_NAME } from "../../../shared/app-name.constants";
import { usePhoneField } from "../../../shared/ui/phone/usePhoneField";
import arrowIcon from "./assets/arrow-left.svg";
import errorIcon from "./assets/error.svg";
import phoneIcon from "./assets/phone.svg";
import type { AuthCardEmits, AuthCardProps } from "./AuthCard.types";

const props = defineProps<AuthCardProps>();
const emit = defineEmits<AuthCardEmits>();
const { emitPhoneChange, handlePhoneDeletion } = usePhoneField((phone) =>
  emit("phoneChanged", phone),
);

const showCooldown = computed(
  () => props.resendSeconds > 0 && !props.verificationUncertain,
);
const showPhoneHelp = computed(() => !props.entryError && !showCooldown.value);
const phoneDescription = computed(() => {
  if (showPhoneHelp.value) {
    return "phone-help";
  }

  if (props.entryError && showCooldown.value) {
    return "entry-error resend-wait";
  }

  return props.entryError ? "entry-error" : "resend-wait";
});

const resendWait = computed(() => {
  const hours = Math.floor(props.resendSeconds / 3_600);
  const minutes = Math.floor((props.resendSeconds % 3_600) / 60);
  const seconds = props.resendSeconds % 60;
  const units = [];

  if (hours > 0) {
    units.push(`${hours}\u00a0ч`);
  }

  if (minutes > 0) {
    units.push(`${minutes}\u00a0мин`);
  }

  if (seconds > 0) {
    units.push(`${seconds}\u00a0с`);
  }

  return units.join(" ");
});

function emitCodeChange(event: globalThis.Event) {
  if (!(event.target instanceof globalThis.HTMLInputElement)) {
    return;
  }

  emit("codeChanged", event.target.value);
}

function submitEntry() {
  if (props.isPhoneEntry) {
    emit("sendRequested");

    return;
  }

  emit("confirmRequested");
}
</script>

<style scoped>
/* Геометрия AuthCard и Field из макета; общая палитра и радиусы принадлежат app. */
.auth-card {
  --auth-card-width: 360px;
  --auth-padding: 32px;
  --auth-field-gap: 6px;
  --auth-action-gap: 16px;
  --auth-focus: #a4a4e9;
  width: min(var(--auth-card-width), 100%);
  padding: var(--auth-padding);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  background: var(--color-surface);
  box-shadow:
    0 1px 2px -1px rgb(0 0 0 / 10%),
    0 1px 3px rgb(0 0 0 / 10%);
}
.brand {
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
  letter-spacing: 0.6px;
}
.title {
  margin: 4px 0 0;
  color: var(--color-foreground);
  font-size: 22px;
  font-weight: 700;
  line-height: 33px;
  letter-spacing: -0.2578px;
}
.entry-form {
  padding-top: 24px;
}
.field-label {
  display: block;
  color: var(--color-foreground-muted);
  font-size: 13px;
  font-weight: 500;
  line-height: 19.5px;
  letter-spacing: -0.0762px;
}
.phone-field {
  position: relative;
  padding-top: var(--auth-field-gap);
}
.auth-input {
  display: block;
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  color: var(--color-foreground);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  outline: none;
}
.auth-input:focus-visible {
  border-color: var(--auth-focus);
}
.auth-input::placeholder {
  color: var(--color-foreground-muted);
  opacity: 1;
}
.phone-input {
  height: 43px;
  padding-left: 36px;
  font-size: 14px;
  letter-spacing: -0.1504px;
}
.phone-icon {
  position: absolute;
  left: 12px;
  top: 20px;
}
.auth-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 45px;
  padding: 12px 0;
  border: 0;
  border-radius: var(--radius-control);
  font-size: 14px;
  font-weight: 600;
  line-height: 21px;
  letter-spacing: -0.1504px;
  cursor: pointer;
}
.primary {
  margin-top: var(--auth-action-gap);
  color: var(--color-on-primary);
  background: var(--color-primary);
}
.auth-button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.ghost {
  color: var(--color-foreground-muted);
  background: transparent;
}
.resend {
  margin-top: 8px;
  color: var(--color-primary);
  border: 1px solid currentColor;
  background: transparent;
}
.resend:disabled:not(.sending) {
  color: var(--color-foreground-muted);
  border-color: var(--color-border);
  opacity: 1;
}
.auth-button.sending {
  opacity: 1;
}
.sending::before {
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-inline-end-color: transparent;
  border-radius: 50%;
  content: "";
}
@media (prefers-reduced-motion: no-preference) {
  .sending::before {
    animation: auth-send-spin 0.75s linear infinite;
  }
}
@keyframes auth-send-spin {
  to {
    transform: rotate(1turn);
  }
}
.change-number {
  margin-top: 4px;
}
.phone-help {
  padding-top: 20px;
  margin: 0;
  color: #5c5c63;
  font-size: 12px;
  line-height: 17.875px;
  letter-spacing: 0.0645px;
  text-align: center;
}
.sent-copy {
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 13px;
  line-height: 19.5px;
  letter-spacing: -0.0762px;
  overflow-wrap: anywhere;
}
.otp-field {
  padding-top: 20px;
}
.otp-input {
  height: 49px;
  margin-top: var(--auth-field-gap);
  font-size: 18px;
  line-height: 27px;
  text-align: center;
  letter-spacing: 6.7605px;
}
.otp-input::placeholder {
  letter-spacing: 6.7605px;
}
.inline-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  color: var(--color-danger);
  font-size: 12px;
  line-height: 18px;
}
.inline-error img {
  flex-shrink: 0;
  margin-top: 2px;
}
.request-feedback {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 18px;
}
.request-feedback:not(.inline-error) {
  color: var(--color-foreground-muted);
}
@media (max-width: 359px) {
  .auth-button {
    font-size: 13px;
  }
  /* Для этой ширины нет макета; подсказка переносится без принудительного разрыва. */
  .phone-help br {
    display: none;
  }
}
</style>
