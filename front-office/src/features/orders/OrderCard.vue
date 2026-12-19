<template>
  <article
    class="order-card"
    :class="[
      statusClass,
      { 'order-card--terminal': isOrderTerminal(props.order) },
    ]"
  >
    <div class="order-card__overview" @click="isOpen = !isOpen">
      <h2 class="order-card__heading" :aria-label="`Заказ №${displayedNumber}`">
        <button
          ref="disclosure"
          type="button"
          class="order-card__header"
          :aria-label="disclosureAccessibleName"
          :aria-controls="detailsId"
          :aria-expanded="isOpen"
        >
          <span class="order-card__title-row">
            <span class="order-card__title">Заказ №{{ displayedNumber }}</span>
            <span class="order-card__stage">{{ displayedStageLabel }}</span>
          </span>
          <span class="order-card__summary">
            <strong v-if="!isOpen">{{ orderTotal }}</strong>
            <ChevronUp v-if="isOpen" aria-hidden="true" />
            <ChevronDown v-else aria-hidden="true" />
          </span>
        </button>
      </h2>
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
    <div v-show="isOpen" :id="detailsId">
      <div class="order-card__details">
        <div v-if="rejectionReason !== null" class="order-card__rejection">
          <strong>Причина отмены</strong>
          <p>{{ rejectionReason }}</p>
        </div>
        <div v-if="props.order.comment" class="order-card__comment">
          <strong>Комментарий к заказу</strong>
          <p>{{ props.order.comment }}</p>
        </div>
        <ul class="order-card__items" aria-label="Состав заказа">
          <li v-for="item in props.order.items" :key="orderItemKey(item)">
            <div class="order-card__item-line">
              <span class="order-card__item-main">
                {{ item.productName
                }}<template v-if="item.portionLabel">
                  ({{ item.portionLabel }})</template
                >
                <span class="order-card__item-quantity"
                  >×{{ item.quantity }}</span
                >
              </span>
              <strong>{{ formatRubles(item.lineTotal) }}</strong>
            </div>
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
      <div class="order-card__perforation" aria-hidden="true"></div>
      <div class="order-card__footer">
        <ui-btn
          v-if="canRepeat"
          class="order-card__repeat"
          :disabled="props.repeatDisabled"
          :loading="props.repeatPending"
          type="button"
          @click="emit('repeat', props.order.id, $event.currentTarget)"
        >
          <RefreshCw class="order-card__repeat-icon" aria-hidden="true" />
          {{ props.repeatFailed ? "Повторить" : "Повторить заказ" }}
        </ui-btn>
        <strong class="order-card__total">
          {{ orderTotal }}
        </strong>
      </div>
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

const orderTotal = computed(() => formatRubles(props.order.total));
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
    `Заказ №${displayedNumber.value}, ${displayedStageLabel.value}, ${orderTotal.value}, ${formattedCreatedAt.value}. ${disclosureLabel.value}`,
);

function requestCancellation(event: MouseEvent): void {
  if (event.currentTarget instanceof HTMLElement) {
    emit("cancel", props.order.id, event.currentTarget, disclosure.value);
  }
}
</script>

<style scoped lang="scss">
.order-card {
  --receipt-surface: #fff9f2;
  --receipt-perforation-radius: var(--customer-space-5);

  container-type: inline-size;
  overflow: hidden;
  color: var(--customer-text-on-surface);
  background: var(--receipt-surface);
  border-radius: var(--customer-radius-xl);
}

.order-card--terminal {
  --receipt-surface: #f1eeeb;
}

.order-card__overview {
  cursor: pointer;
}

.order-card__overview:has(.order-card__header:focus-visible) {
  outline: 2px solid var(--customer-focus-ring);
  outline-offset: -2px;
}

.order-card__heading {
  margin: 0;
  font: inherit;
}

.order-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
  width: 100%;
  min-height: 44px;
  padding: var(--customer-space-6) var(--customer-space-10) 0;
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

.order-card__title-row,
.order-card__summary {
  display: flex;
  align-items: center;
  gap: var(--customer-space-5);
}

.order-card__title-row {
  flex: 1;
  flex-wrap: wrap;
  min-width: 0;
}

.order-card__header[aria-expanded="true"] .order-card__title-row {
  justify-content: space-between;
}

.order-card__title {
  font-size: var(--customer-font-size-xl);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
  overflow-wrap: anywhere;
}

.order-card__stage {
  padding: var(--customer-space-2) var(--customer-space-6);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-xs);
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

.order-card--ready .order-card__stage,
.order-card--issued .order-card__stage {
  color: var(--customer-color-success-text);
  background: var(--customer-color-success-surface);
}

.order-card--rejected .order-card__stage {
  color: var(--customer-danger);
  background: var(--customer-color-danger-surface);
}

.order-card__summary strong,
.order-card__total {
  font-weight: var(--customer-font-weight-black);
  line-height: var(--customer-line-height-compact);
  white-space: nowrap;
}

.order-card__summary strong {
  font-size: var(--customer-font-size-2xl);
}

.order-card__summary svg,
.order-card__repeat-icon {
  flex: none;
  width: var(--customer-font-size-md);
  height: var(--customer-font-size-md);
}

.order-card__meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
  padding: 0 var(--customer-space-10) var(--customer-space-7);
}

.order-card__meta-row:has(.order-card__cancel) {
  padding-bottom: 0;
}

.order-card__meta {
  color: var(--customer-color-text-secondary-on-surface);
}

.order-card__meta,
.order-card__item-quantity,
.order-card__modifier,
.order-card__rejection {
  font-size: var(--customer-font-size-sm);
  line-height: var(--customer-line-height-label);
}

.order-card__details {
  display: grid;
  gap: var(--customer-space-7);
  padding: 0 var(--customer-space-10) var(--customer-space-7);
}

.order-card__rejection {
  display: grid;
  gap: var(--customer-space-3);
  padding: var(--customer-space-5) var(--customer-space-6);
  background: var(--customer-color-danger-surface);
  border-radius: var(--customer-radius-sm);
  overflow-wrap: anywhere;
}

.order-card__rejection strong {
  color: var(--customer-danger);
  font-size: var(--customer-font-size-xs);
}

.order-card__rejection p {
  margin: 0;
  white-space: pre-wrap;
}

.order-card__comment {
  font-size: var(--customer-font-size-body);
  overflow-wrap: anywhere;
}
.order-card__comment p {
  white-space: pre-wrap;
  margin: 0;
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
  gap: var(--customer-space-3);
}

.order-card__item-line {
  display: flex;
  align-items: baseline;
  gap: var(--customer-space-5);
  font-size: var(--customer-font-size-md);
  line-height: var(--customer-line-height-label);
  overflow-wrap: anywhere;
}

.order-card__item-line::after {
  flex: 1 0 var(--customer-space-6);
  height: 2px;
  background-image: radial-gradient(
    circle,
    var(--customer-color-blue-700-45) 0.5px,
    transparent 1px
  );
  background-repeat: repeat-x;
  background-size: var(--customer-space-4) 100%;
  content: "";
}

.order-card__item-line strong {
  order: 1;
  font-weight: var(--customer-font-weight-extrabold);
  white-space: nowrap;
}

.order-card__item-main {
  min-width: 0;
  font-weight: var(--customer-font-weight-extrabold);
}

.order-card__item-quantity {
  display: inline-block;
  margin-inline-start: var(--customer-space-4);
  font-weight: var(--customer-font-weight-semibold);
}

.order-card__modifier {
  overflow-wrap: anywhere;
}

.order-card__perforation {
  display: grid;
  align-items: center;
  height: calc(2 * var(--receipt-perforation-radius));
  // Match the history canvas at the cutouts while keeping the receipt backing continuous.
  background:
    radial-gradient(
      circle at left,
      var(--customer-background) calc(var(--receipt-perforation-radius) - 0.5px),
      transparent var(--receipt-perforation-radius)
    ),
    radial-gradient(
      circle at right,
      var(--customer-background) calc(var(--receipt-perforation-radius) - 0.5px),
      transparent var(--receipt-perforation-radius)
    );
}

.order-card__perforation::after {
  margin-inline: var(--receipt-perforation-radius);
  border-top: 1px dashed var(--customer-color-blue-700-45);
  content: "";
}

.order-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
  min-height: 50px;
  padding: 0 var(--customer-space-10) var(--customer-space-4);
}

.order-card__total {
  margin-inline-start: auto;
  font-size: var(--customer-font-size-3xl);
}

.order-card__repeat,
.order-card__cancel {
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-extrabold);
}

.order-card__repeat {
  gap: var(--customer-space-4);
  color: var(--customer-color-blue-500);
  text-align: left;
}

.order-card__cancel {
  flex: none;
  color: var(--customer-danger);
}

@container (max-width: 19rem) {
  .order-card--created .order-card__header[aria-expanded="false"],
  .order-card--created
    .order-card__header[aria-expanded="false"]
    .order-card__title-row,
  .order-card--created
    .order-card__header[aria-expanded="false"]
    .order-card__summary {
    gap: var(--customer-space-3);
  }
}

@media (hover: hover) {
  .order-card__overview:hover:not(:has(.order-card__cancel:hover))
    .order-card__summary
    svg {
    color: var(--customer-color-blue-500);
  }

  .order-card__repeat:hover:enabled,
  .order-card__cancel:hover:enabled {
    text-decoration: underline;
  }
}
</style>
