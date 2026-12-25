<template>
  <OperationsModal
    open
    layout="confirmation"
    title="Карточка клиента"
    :class="{
      'customer-panel--profile': customer && !confirming,
      'customer-panel--compact':
        customer && !confirming && !customer.history.length,
    }"
    :persistent="saving"
    @close="close"
  >
    <template #header="{ titleId }">
      <div v-if="customer && !confirming" class="customer-panel__header">
        <span class="customer-panel__avatar" aria-hidden="true">
          {{ presentCustomer(customer).initials }}
        </span>
        <div>
          <h2 :id="titleId">{{ customer.name }}</h2>
          <p>{{ customerPhone }}</p>
        </div>
        <button
          class="customer-panel__close"
          type="button"
          aria-label="Закрыть карточку клиента"
          @click="close"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <h2 v-else :id="titleId" class="customer-panel__title">
        {{ confirmationTitle }}
      </h2>
    </template>

    <div ref="body" class="customer-panel__body" tabindex="-1">
      <div v-show="customer && !confirming">
        <template v-if="customer">
          <p class="customer-panel__registration">
            В приложении с
            <time :datetime="customer.registeredAt">
              {{ CUSTOMER_DATE_FORMAT.format(new Date(customer.registeredAt)) }}
            </time>
          </p>
          <div class="customer-panel__status">
            <OperationsBadge
              :label="customer.blocked ? 'Не активен' : 'Активен'"
              :tone="customer.blocked ? 'rejected' : 'confirmed'"
              :class="{ 'customer-panel__inactive': customer.blocked }"
            />
            <button
              ref="lock"
              class="customer-panel__lock"
              :class="{ 'customer-panel__lock--allow': customer.blocked }"
              type="button"
              :aria-label="
                customer.blocked ? 'Разрешить заказы' : 'Заблокировать заказы'
              "
              aria-haspopup="dialog"
              @click="openConfirmation"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <rect x="4" y="10" width="16" height="10" rx="2" />
                <path v-if="customer.blocked" d="M8 10V7a4 4 0 0 1 7.8-1.2" />
                <path v-else d="M8 10V7a4 4 0 1 1 8 0v3" />
              </svg>
            </button>
          </div>
          <dl
            v-if="customer.blocked && customer.blockReason !== null"
            class="customer-panel__reason"
          >
            <dt>Причина блокировки</dt>
            <dd>{{ customer.blockReason }}</dd>
          </dl>
        </template>

        <CustomerOrderHistory
          :customer-id="props.customerId"
          v-bind="{ accessToken: props.accessToken }"
          @session-expired="emit('sessionExpired')"
        />

        <details
          v-if="customer && customer.history.length"
          class="customer-panel__restrictions"
          open
        >
          <summary>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l4 2" />
            </svg>
            <span>История ограничений</span>
            <span class="customer-panel__chevron" aria-hidden="true" />
          </summary>
          <ol class="customer-panel__events" aria-label="История ограничений">
            <li v-for="(event, index) in customer.history" :key="index">
              <strong>{{
                event.action === "blocked"
                  ? "Заказы заблокированы"
                  : "Заказы разрешены"
              }}</strong>
              <div class="customer-panel__event-meta">
                <span>{{
                  event.actorName ?? displayMaskedPhone(event.actorPhoneE164)
                }}</span>
                <time :datetime="event.occurredAt">
                  {{ CUSTOMER_EVENT_FORMAT.format(new Date(event.occurredAt)) }}
                </time>
              </div>
              <p v-if="event.reason !== null && !event.currentBlock">
                {{ event.reason }}
              </p>
            </li>
          </ol>
        </details>
      </div>

      <form
        v-if="customer && confirming"
        :id="formId"
        class="customer-panel__confirmation"
        :aria-busy="saving"
        @submit.prevent="submit"
      >
        <p class="customer-panel__confirmation-identity">
          {{ customer.name }}<br />
          {{ customerPhone }}
        </p>
        <p>
          {{
            customer.blocked
              ? "Клиент снова сможет оформлять заказы в приложении."
              : "Клиент сможет войти в приложение. Текущие заказы сохранятся, оформить новые не получится."
          }}
        </p>
        <OperationsInput
          v-if="!customer.blocked"
          v-model="reason"
          label="Причина блокировки"
          type="textarea"
          :disabled="saving"
          required
        />
      </form>

      <p v-if="state.kind === 'loading'" role="status">
        {{
          saving ? "Обновляем карточку клиента…" : "Загружаем карточку клиента…"
        }}
      </p>
      <p v-else-if="readError" role="alert">{{ readError }}</p>
    </div>

    <template v-if="confirming || !customer" #actions>
      <OperationsButton
        class="customer-panel__action"
        :label="customer ? 'Отмена' : 'Закрыть'"
        kind="secondary"
        :disabled="saving"
        @click="close"
      />
      <OperationsButton
        v-if="customer"
        class="customer-panel__action"
        :class="{ 'customer-panel__action--block': !customer.blocked }"
        :label="submitLabel"
        :kind="customer.blocked ? 'primary' : 'destructive'"
        type="submit"
        :form="formId"
        :disabled="!canSubmit"
      />
      <OperationsButton
        v-else-if="state.kind === 'failed'"
        class="customer-panel__action"
        label="Повторить"
        @click="load"
      />
    </template>
  </OperationsModal>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  readonly,
  useId,
  useTemplateRef,
  watch,
} from "vue";
import {
  displayMaskedPhone,
  displayPhone,
} from "../../../shared/ui/phone/phone";
import OperationsBadge from "../../../shared/ui/operations/OperationsBadge.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import CustomerOrderHistory from "./CustomerOrderHistory.vue";
import { useCustomerModeration } from "../customer-moderation";
import { presentCustomer } from "../users.presenter";
import {
  CUSTOMER_DATE_FORMAT,
  CUSTOMER_EVENT_FORMAT,
} from "../users.constants";
import type {
  CustomerModerationEmits,
  CustomerModerationProps,
} from "../customer-moderation.types";

const props = defineProps<CustomerModerationProps>();
const emit = defineEmits<CustomerModerationEmits>();
const formId = useId();
const body = useTemplateRef<globalThis.HTMLDivElement>("body");
const lock = useTemplateRef<globalThis.HTMLButtonElement>("lock");
const {
  state,
  customer,
  saving,
  confirming,
  reason,
  canSubmit,
  readError,
  load,
  submit,
  openConfirmation,
  cancelConfirmation,
} = useCustomerModeration(props, {
  statusRead: (id, blocked) => emit("statusRead", id, blocked),
  sessionExpired: () => emit("sessionExpired"),
});

defineExpose({ saving: readonly(saving) });

const customerPhone = computed(() =>
  customer.value ? displayPhone(customer.value.phone) : "",
);
const confirmationTitle = computed(() => {
  if (!customer.value || !confirming.value) {
    return "Карточка клиента";
  }

  return customer.value.blocked ? "Разрешить заказы?" : "Заблокировать заказы?";
});
const submitLabel = computed(() => {
  if (saving.value) {
    return "Сохраняем…";
  }

  return customer.value?.blocked ? "Разрешить" : "Заблокировать";
});

watch(
  [confirming, () => state.value.kind, saving],
  ([active, phase, pending], [wasConfirming]) => {
    if (phase === "loading" || pending) {
      return;
    }

    void nextTick(() => {
      const target = !active && wasConfirming ? lock.value : body.value;

      target?.focus({ preventScroll: true });
    });
  },
  { flush: "post" },
);

function close() {
  if (saving.value) {
    return;
  }

  if (confirming.value && customer.value !== null) {
    cancelConfirmation();

    return;
  }

  emit("close");
}
</script>

<style scoped>
:global(
  .operations-modal.operations-modal--confirmation.customer-panel--compact
) {
  padding-bottom: 12px;
}
:global(
  .operations-modal.operations-modal--confirmation.customer-panel--profile
    .operations-modal__body
) {
  padding-bottom: 0;
}
.customer-panel__header {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 44px;
  align-items: start;
  gap: 12px;
}
.customer-panel__avatar,
.customer-panel__close,
.customer-panel__lock {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
}
.customer-panel__avatar {
  border-radius: 50%;
  background: var(--color-background);
  color: var(--color-foreground-muted);
  font-size: 14px;
  font-weight: 700;
}
.customer-panel__title,
.customer-panel__header h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  line-height: 28px;
  overflow-wrap: anywhere;
}
.customer-panel__header p,
.customer-panel__registration {
  margin: 2px 0 0;
  color: var(--color-foreground-muted);
  font-size: 14px;
  line-height: 20px;
}
.customer-panel__close,
.customer-panel__lock {
  border: 0;
  border-radius: var(--radius-control);
  padding: 0;
  cursor: pointer;
}
.customer-panel__close {
  background: transparent;
  color: var(--color-foreground-muted);
}
.customer-panel__lock {
  background: var(--operations-danger-surface);
  color: var(--color-danger);
}
.customer-panel__lock--allow {
  background: var(--operations-confirmed-surface);
  color: var(--operations-confirmed-foreground);
}
.customer-panel__close:focus-visible,
.customer-panel__lock:focus-visible,
.customer-panel__restrictions summary:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.customer-panel__body {
  outline: none;
}
.customer-panel__body > p {
  margin: 0;
}
.customer-panel__status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-block: 8px;
}
.customer-panel__status :deep(.operations-badge) {
  padding: 4px 9px;
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}
.customer-panel__status :deep(.customer-panel__inactive) {
  color: color-mix(in srgb, var(--color-danger) 90%, var(--color-foreground));
}
.customer-panel__reason {
  margin: 10px 0 16px;
  font-size: 14px;
  line-height: 20px;
}
.customer-panel__reason dt {
  color: var(--color-foreground-muted);
  font-size: 13px;
}
.customer-panel__reason dd {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.customer-panel__restrictions {
  border-top: 1px solid var(--color-border);
}
.customer-panel__restrictions summary {
  display: grid;
  grid-template-columns: 18px 1fr 8px;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  font-size: 14px;
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}
.customer-panel__restrictions summary::-webkit-details-marker {
  display: none;
}
.customer-panel__restrictions svg {
  color: var(--color-foreground-muted);
}
.customer-panel__chevron {
  width: 6px;
  height: 6px;
  border: solid var(--color-foreground-muted);
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
}
.customer-panel__restrictions[open] .customer-panel__chevron {
  transform: rotate(225deg);
}
.customer-panel__events {
  max-height: min(32dvh, 240px);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.customer-panel__events li {
  padding: 8px 0;
  border-top: 1px solid var(--color-border);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.customer-panel__event-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
  color: var(--color-foreground-muted);
  font-size: 12px;
}
.customer-panel__events p {
  margin: 2px 0 0;
  color: var(--color-foreground-muted);
  font-size: 13px;
  white-space: pre-wrap;
}
.customer-panel__confirmation {
  display: grid;
  gap: 16px;
  font-size: 14px;
  line-height: 20px;
}
.customer-panel__confirmation p {
  margin: 0;
  overflow-wrap: anywhere;
}
.customer-panel__confirmation-identity {
  color: var(--color-foreground-muted);
}
.customer-panel__confirmation :deep(.operations-field__label) {
  color: var(--color-foreground);
  font-weight: 600;
}
.customer-panel__confirmation :deep(.operations-field__label)::after {
  content: " *";
  color: var(--color-danger);
}
.customer-panel__confirmation :deep(.operations-field__input--textarea) {
  height: 64px;
}
.customer-panel__action {
  min-height: 44px;
  font-weight: 600;
}
.customer-panel__action--block {
  background: var(--color-danger);
  color: var(--color-on-primary);
}
</style>
