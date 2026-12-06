<template>
  <section class="auth-screen" :aria-busy="props.isLoading || undefined">
    <div class="auth-content">
      <div class="state-icon" aria-hidden="true">
        <component
          :is="presentation.icon"
          class="state-icon-icon"
          aria-hidden="true"
        />
      </div>

      <header class="auth-heading">
        <h1 class="auth-title">{{ presentation.title }}</h1>
        <p class="auth-description" aria-live="polite">
          {{ props.contextDescription ?? presentation.description(state) }}
        </p>
      </header>

      <AuthForm
        :state="state"
        :name-readonly="props.nameReadonly"
        :is-loading="props.isLoading"
        :is-resending="props.isResending"
        :can-resume-otp="props.canResumeOtp"
        :otp="otp"
        :resend-remaining-seconds="resendRemainingSeconds"
        @back-to-phone="emit('backToPhone')"
        @send-code="emit('sendCode')"
        @submit-name="emit('submitName')"
        @update-name="emit('updateName', $event)"
        @update-otp="emit('updateOtp', $event)"
        @update-phone="emit('updatePhone', $event)"
        @verify-otp="emit('verifyOtp', $event)"
      />
      <slot name="footer" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";

import AuthForm from "./AuthForm.vue";
import type { AuthFormEmits } from "./AuthForm.types";
import { AUTH_SCREEN_PRESENTATION } from "./AuthScreen.constants";
import type { AuthScreenProps } from "./AuthScreen.types";

const props = defineProps<AuthScreenProps>();

const emit = defineEmits<AuthFormEmits>();

const presentation = computed(() => AUTH_SCREEN_PRESENTATION[props.state.step]);
</script>

<style scoped lang="scss">
.auth-screen {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: safe center;
  width: 100%;
  min-height: 0;
  padding: var(--customer-space-17) var(--customer-space-9);
  overflow-y: auto;
  background: var(--customer-background);
}

.auth-content {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: var(--customer-size-content-auth);
  gap: var(--customer-space-14);
}

.state-icon {
  display: grid;
  width: var(--customer-size-state-icon);
  height: var(--customer-size-state-icon);
  place-items: center;
  border-radius: var(--customer-radius-round);
  background: var(--customer-surface);
  box-shadow: var(--customer-shadow-state);
  color: var(--customer-background);
  font-size: var(--customer-font-size-6xl);
}

.state-icon-icon {
  width: 1.75rem;
  height: 1.75rem;
}

.auth-heading {
  text-align: center;
}

.auth-title {
  margin: 0;
  color: var(--customer-text);
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
  letter-spacing: var(--customer-letter-spacing-tight);
  line-height: var(--customer-line-height-page-heading);
}

.auth-description {
  margin: var(--customer-space-3) 0 0;
  color: var(--customer-color-white-65);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-semibold);
  line-height: var(--customer-line-height-body);
}

@media (max-height: 32rem) {
  .auth-screen {
    padding-block: var(--customer-space-5);
  }

  .auth-content {
    gap: var(--customer-space-7);
  }

  .state-icon {
    display: none;
  }

  .auth-heading {
    position: sticky;
    z-index: 1;
    top: 0;
    background: var(--customer-background);
  }

  .auth-title {
    font-size: var(--customer-font-size-4xl);
  }
}
</style>
