<template>
  <article
    class="order-card"
    :class="[statusClass, { 'order-card--terminal': terminal }]"
  >
    <div class="order-card__overview" @click="isOpen = !isOpen">
      <button
        ref="disclosure"
        type="button"
        class="order-card__header"
        :aria-label="disclosureAccessibleName"
        :aria-controls="detailsId"
        :aria-expanded="isOpen"
      >
        <span class="order-card__topline">
          <span class="order-card__title-row">
            <span class="order-card__title">Заказ №{{ displayedNumber }}</span>
            <span class="order-card__stage">{{ displayedStageLabel }}</span>
          </span>
          <span class="order-card__summary">
            <strong>{{ formatRubles(props.order.total) }}</strong>
            <ChevronUp v-if="isOpen" aria-hidden="true" />
            <ChevronDown v-else aria-hidden="true" />
          </span>
        </span>
      </button>
      <div class="order-card__meta-row">
        <span class="order-card__meta">{{ formattedCreatedAt }}</span>
        <ui-btn
          v-if="canCancel"
          type="button"
          class="order-card__cancel"
          :aria-label="`Отменить заказ №${displayedNumber}`"
          :disabled="props.cancelDisabled"
          @click.stop="requestCancellation"
        >
          Отменить
        </ui-btn>
      </div>
    </div>
    <div v-if="isOpen" :id="detailsId" class="order-card__details">
      <p v-if="rejectionReason !== null" class="order-card__rejection">
        {{ rejectionReason }}
      </p>
      <ul class="order-card__items" aria-label="Состав заказа">
        <li v-for="item in props.order.items" :key="orderItemKey(item)">
          <span class="order-card__item-main">
            {{ item.productName
            }}<template v-if="item.portionLabel">
              ({{ item.portionLabel }})</template
            >
            <span class="order-card__item-quantity">×{{ item.quantity }}</span>
          </span>
          <strong>{{ formatRubles(item.lineTotal) }}</strong>
          <span
            v-for="modifier in item.modifiers"
            :key="modifier.modifierOptionId"
            class="order-card__modifier"
          >
            + {{ modifier.modifierName }}
          </span>
        </li>
      </ul>
    </div>
    <div
      v-if="canRepeat"
      class="order-card__actions"
      :class="{ 'order-card__actions--after-details': isOpen }"
    >
      <ui-btn
        class="order-card__repeat"
        :disabled="props.repeatDisabled"
        :loading="props.repeatPending"
        type="button"
        @click="emit('repeat', props.order.id, $event.currentTarget)"
      >
        <RefreshCw class="order-card__repeat-icon" aria-hidden="true" />
        {{ props.repeatFailed ? "Повторить" : "Повторить заказ" }}
      </ui-btn>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-vue-next";
import { formatRubles } from "@/entities/customer/model/money";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import type { OrderCardEmits, OrderCardProps } from "./OrderCard.types";
import { orderItemKey } from "./order-item-key";
import {
  canCustomerCancelOrder,
  formatCustomerOrderNumber,
  formatOrderCreatedAt,
  isOrderIssued,
  isOrderRejected,
  isOrderTerminal,
} from "./order-status";
import { orderStatusMessages } from "./order-status.constants";

const props = defineProps<OrderCardProps>();
const emit = defineEmits<OrderCardEmits>();
const isOpen = ref(false);
const disclosure = ref<HTMLButtonElement | null>(null);
const detailsId = `order-card-details-${props.order.id}`;

const rejected = computed(() => isOrderRejected(props.order));
const terminal = computed(() => isOrderTerminal(props.order));
const rejectionReason = computed(() => {
  const { rejection } = props.order;

  if (
    !props.customerId ||
    !rejection ||
    rejection.actorId === props.customerId
  ) {
    return null;
  }

  return rejection.reason;
});
const statusClass = computed(() =>
  rejected.value
    ? "order-card--rejected"
    : `order-card--${props.order.stage.toLowerCase()}`,
);
const displayedStageLabel = computed(() =>
  rejected.value ? orderStatusMessages.rejected : props.stageLabel,
);
const canRepeat = computed(() => isOrderIssued(props.order));
const canCancel = computed(() => canCustomerCancelOrder(props.order));

const formattedCreatedAt = computed(() =>
  formatOrderCreatedAt(props.order.createdAt),
);
const displayedNumber = computed(() =>
  formatCustomerOrderNumber(props.order.number),
);
const disclosureLabel = computed(() =>
  isOpen.value ? "Скрыть состав" : "Показать состав",
);
const disclosureAccessibleName = computed(
  () =>
    `Заказ №${displayedNumber.value}, ${displayedStageLabel.value}, ${formatRubles(props.order.total)}, ${formattedCreatedAt.value}. ${disclosureLabel.value}`,
);

function requestCancellation(event: MouseEvent): void {
  if (event.currentTarget instanceof HTMLElement) {
    emit("cancel", props.order.id, event.currentTarget, disclosure.value);
  }
}
</script>

<style scoped lang="scss">
.order-card {
  overflow: hidden;
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-xl);
}
.order-card--terminal {
  color: var(--customer-text);
  background: var(--customer-surface-muted);
  box-shadow: none;
}
.order-card__overview {
  cursor: pointer;
}
.order-card__overview:has(> .order-card__header:focus-visible) {
  outline: 2px solid var(--customer-focus-ring);
  outline-offset: -2px;
}
@media (hover: hover) {
  .order-card__overview:hover:not(:has(.order-card__cancel:hover)) {
    background: var(--customer-surface-info);
  }
  .order-card--terminal
    .order-card__overview:hover:not(:has(.order-card__cancel:hover)) {
    background: var(--customer-surface-muted-on-brand);
  }
}
.order-card__header {
  display: grid;
  width: 100%;
  min-height: 44px;
  padding: var(--customer-space-9) var(--customer-space-10)
    var(--customer-space-2);
  color: inherit;
  background: transparent;
  border: 0;
  font: inherit;
  text-align: left;
  cursor: inherit;
}
.order-card__header:focus-visible {
  outline: none;
}
.order-card__topline,
.order-card__title-row,
.order-card__summary {
  display: flex;
  align-items: center;
}
.order-card__topline {
  justify-content: space-between;
  gap: var(--customer-space-7);
}
.order-card__title-row {
  flex-wrap: wrap;
  gap: var(--customer-space-5);
  min-width: 0;
}
.order-card__title {
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
}
.order-card__stage {
  max-inline-size: 100%;
  padding: var(--customer-space-2) var(--customer-space-6);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-2xs);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
  overflow-wrap: anywhere;
}
.order-card--created .order-card__stage {
  color: var(--customer-color-warning-text);
  background: var(--customer-color-warning-surface);
}
.order-card--accepted .order-card__stage {
  color: var(--customer-color-blue-500);
  background: var(--customer-color-info-surface);
}
.order-card--preparing .order-card__stage {
  color: var(--customer-color-preparing-text);
  background: var(--customer-color-preparing-surface);
}
.order-card--ready .order-card__stage {
  color: var(--customer-color-success-text);
  background: var(--customer-color-success-surface);
}
.order-card--issued .order-card__stage {
  color: var(--customer-text-on-surface);
  background: var(--customer-color-white-82);
}
.order-card--rejected .order-card__stage {
  color: var(--customer-danger);
  background: var(--customer-color-danger-surface);
}
.order-card__summary {
  flex: 0 0 auto;
  gap: var(--customer-space-5);
}
.order-card__summary strong {
  color: var(--customer-color-blue-500);
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-black);
  white-space: nowrap;
}
.order-card--terminal .order-card__summary strong {
  color: var(--customer-text);
}
.order-card__summary svg {
  flex: 0 0 auto;
  width: var(--customer-font-size-md);
  height: var(--customer-font-size-md);
  color: var(--customer-color-blue-700-45);
}
.order-card--terminal .order-card__summary svg {
  color: var(--customer-text-strong-on-brand);
}
.order-card__meta,
.order-card__item-quantity,
.order-card__modifier {
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-xs);
  font-weight: var(--customer-font-weight-semibold);
}
.order-card__meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
  padding: 0 var(--customer-space-10) var(--customer-space-9);
}
.order-card--terminal .order-card__meta,
.order-card--terminal .order-card__item-quantity,
.order-card--terminal .order-card__modifier {
  color: inherit;
}
.order-card__details {
  display: grid;
  gap: var(--customer-space-7);
  padding: var(--customer-space-8) var(--customer-space-10)
    var(--customer-space-10);
  background: var(--customer-surface-info);
  border-top: 1px solid var(--customer-border-subtle-on-surface);
}
.order-card__rejection {
  margin: 0;
  font-size: var(--customer-font-size-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.order-card--terminal .order-card__details {
  background: var(--customer-surface-muted-on-brand);
  border-color: var(--customer-border-subtle-on-brand);
}
.order-card__items {
  display: grid;
  gap: var(--customer-space-5);
  padding: 0;
  margin: 0;
  list-style: none;
}
.order-card__items li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--customer-space-3) var(--customer-space-7);
  padding-bottom: var(--customer-space-5);
  border-bottom: 1px solid var(--customer-border-subtle-on-surface);
}
.order-card__items li:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}
.order-card--terminal .order-card__items li {
  border-color: var(--customer-border-subtle-on-brand);
}
.order-card__item-main {
  min-width: 0;
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
  overflow-wrap: anywhere;
}
.order-card__item-quantity {
  display: inline-block;
  margin-inline-start: var(--customer-space-5);
  white-space: nowrap;
}
.order-card__item-main + strong {
  color: var(--customer-color-blue-500);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
  white-space: nowrap;
}
.order-card--terminal .order-card__item-main + strong {
  color: var(--customer-text);
}
.order-card__modifier {
  grid-column: 1 / -1;
}
.order-card__actions {
  display: flex;
  justify-content: flex-end;
  padding: 0 var(--customer-space-10) var(--customer-space-10);
}
.order-card__actions--after-details {
  padding-top: var(--customer-space-9);
}
.order-card__repeat {
  gap: var(--customer-space-5);
  padding: var(--customer-space-5) var(--customer-space-8);
  color: var(--customer-color-text-on-brand);
  border: 1px solid currentColor;
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
}
.order-card__repeat-icon {
  flex: none;
  width: var(--customer-size-icon-sm);
  height: var(--customer-size-icon-sm);
}
.order-card__cancel {
  flex: none;
  padding-inline: var(--customer-space-7);
  color: var(--customer-danger);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
}
.order-card__cancel:focus-visible {
  outline: 2px solid var(--customer-focus-ring);
  outline-offset: -2px;
}
.order-card__cancel:disabled {
  color: var(--customer-color-text-secondary-on-surface);
  cursor: default;
}
</style>
