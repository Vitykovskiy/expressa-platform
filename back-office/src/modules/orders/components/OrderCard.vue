<template>
  <article
    :id="props.order.id"
    class="order-card"
    :class="{
      'order-card--warning': attention && !attention.critical,
      'order-card--critical': attention?.critical,
    }"
    :aria-busy="props.pending"
    :aria-label="`Заказ ${props.order.number}`"
    tabindex="-1"
  >
    <header class="order-card__header">
      <div class="order-card__identity">
        <p class="order-card__number">{{ props.order.number }}</p>
        <OperationsBadge :label="stageLabel" :tone="props.order.stage" />
      </div>
      <div class="order-card__times">
        <span
          :class="{
            'order-card__attention': attention && attention.reason !== 'pickup',
          }"
        >
          <svg
            v-if="attention && attention.reason !== 'pickup'"
            class="order-card__timer"
            width="14"
            height="14"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="10" cy="11.5" r="7" />
            <path d="M8 1.5h4M10 8v4M15 6.5l2-2" />
          </svg>
          {{ props.order.createdLabel }}
        </span>
        <span
          class="order-card__pickup"
          :class="{ 'order-card__attention': attention?.reason === 'pickup' }"
        >
          <img :src="ORDER_CLOCK_ICON" alt="" />
          {{ props.order.pickupLabel }}
        </span>
      </div>
      <h2 v-if="props.order.customerId !== null" class="order-card__name">
        <button
          class="order-card__customer"
          type="button"
          aria-haspopup="dialog"
          :aria-label="`Карточка клиента: ${props.order.customerName}, ${props.order.customerPhone}`"
          @click="openCustomer"
        >
          <span class="order-card__customer-name">{{
            props.order.customerName
          }}</span>
          <span class="order-card__detail-copy">{{
            props.order.customerPhone
          }}</span>
        </button>
      </h2>
      <div v-else class="order-card__customer-details">
        <h2 class="order-card__name">{{ props.order.customerName }}</h2>
        <p class="order-card__detail-copy">{{ props.order.customerPhone }}</p>
      </div>
    </header>
    <details
      v-if="props.order.comment"
      :key="props.order.id"
      class="order-card__comment"
      open
    >
      <summary>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M6 3h9l6 6v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z"
          />
          <path d="M14 3v5a2 2 0 0 0 2 2h5" />
        </svg>
        Пожелания
        <span class="order-card__chevron" aria-hidden="true" />
      </summary>
      <p>{{ props.order.comment }}</p>
    </details>
    <section class="order-card__section" aria-label="Состав заказа">
      <ul class="order-card__lines" aria-label="Сохранённый состав">
        <li
          v-for="line in props.order.lines"
          :key="line.key"
          class="order-card__line"
        >
          <div class="order-card__item">
            <span class="order-card__item-label">{{ line.label }}</span>
            <span class="order-card__price">{{ line.total }}</span>
          </div>
          <p v-if="line.modifiers" class="order-card__detail-copy">
            {{ line.modifiers }}
          </p>
        </li>
      </ul>
    </section>
    <div class="order-card__summary">
      <button
        class="order-card__disclosure"
        type="button"
        :aria-expanded="statusesOpen"
        :aria-controls="`${props.order.id}-statuses`"
        @click="statusesOpen = !statusesOpen"
      >
        Статусы
        <span class="order-card__chevron" aria-hidden="true" />
      </button>
      <p class="order-card__total">{{ props.order.totalLabel }}</p>
    </div>
    <section
      v-show="statusesOpen"
      :id="`${props.order.id}-statuses`"
      class="order-card__history"
      aria-label="История заказа"
    >
      <ol class="order-card__lines order-card__history-events">
        <li
          v-for="event in props.order.statuses"
          :key="event.key"
          class="order-card__detail-copy"
        >
          {{ event.label }}
        </li>
      </ol>
      <p v-if="props.order.rejectionReason" class="order-card__detail-copy">
        Причина отмены — {{ props.order.rejectionReason }}
      </p>
    </section>
    <div v-if="actionable" class="order-card__actions">
      <OperationsButton
        v-if="props.order.stage === 'created'"
        class="order-card__action"
        label="Подтвердить"
        :disabled="unavailable"
        @click="emit('confirm', props.order.id)"
      />
      <OperationsButton
        v-else-if="props.order.stage === 'confirmed'"
        class="order-card__action"
        label="Готово к выдаче"
        :disabled="unavailable"
        @click="emit('ready', props.order.id)"
      />
      <OperationsButton
        v-else-if="props.order.stage === 'ready'"
        class="order-card__action"
        label="Выдать заказ"
        :disabled="unavailable"
        @click="emit('issue', props.order.id)"
      />
      <OperationsButton
        class="order-card__action"
        :label="ORDER_CANCEL_ACTION_LABEL"
        kind="destructive"
        :disabled="unavailable"
        @click="emit('reject', props.order.id)"
      />
    </div>
    <p v-if="props.pending" class="order-card__pending" role="status">
      Выполняем…
    </p>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import OperationsBadge from "../../../shared/ui/operations/OperationsBadge.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import { ORDER_CANCEL_ACTION_LABEL } from "../orders.constants";
import { useOrderRemindersStore } from "../order-reminders.store";
import { ORDER_CLOCK_ICON, ORDER_STAGE_LABELS } from "./OrderCard.constants";
import type { OrderCardProps, OrderCardEmits } from "./OrderCard.types";

const props = defineProps<OrderCardProps>();
const emit = defineEmits<OrderCardEmits>();
const statusesOpen = ref(false);
const reminders = useOrderRemindersStore();
const attention = computed(() => {
  const item = reminders.byOrder.get(props.order.id);

  if (!item) {
    return null;
  }

  const expected = item.reason === "confirmation" ? "created" : "confirmed";

  return props.order.stage === expected ? item : null;
});

const stageLabel = computed(() => ORDER_STAGE_LABELS[props.order.stage]);
const unavailable = computed(() => props.disabled || props.pending);

const actionable = computed(
  () => props.order.stage !== "closed" && props.order.stage !== "rejected",
);

function openCustomer(event: MouseEvent) {
  const { customerId } = props.order;
  const trigger = event.currentTarget;

  if (customerId !== null && trigger instanceof globalThis.HTMLButtonElement) {
    emit("openCustomer", customerId, trigger);
  }
}
</script>

<style scoped>
/* Шрифт номера и его URL принадлежат карточке; общий Inter не заменяет моноширинный номер. */
@font-face {
  font-family: "Fira Mono";
  src: url("/orders/FiraMono-Medium.ttf") format("truetype");
  font-style: normal;
  font-weight: 500;
  font-display: swap;
}

/* Локальная плотность карточки и её тень не имеют токенов продукта; цвета и радиус берём из темы. */
.order-card {
  min-width: 0;
  padding: 8px 12px;
  scroll-margin-block-start: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  background: var(--color-surface);
  box-shadow: 0 1px 4px rgb(0 0 0 / 8%);
  color: var(--color-foreground);
}

/* Геометрия шапки, номер и строка получения сохраняют локальные размеры и интервалы. */
.order-card__header {
  display: grid;
  gap: 2px;
}
.order-card__identity {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.order-card__number {
  min-width: 0;
  margin: 0;
  color: var(--color-foreground-muted);
  font-family: "Fira Mono", monospace;
  font-size: 13px;
  font-weight: 500;
  line-height: 19.5px;
  overflow-wrap: anywhere;
}
.order-card__times {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  color: var(--color-foreground-muted);
  font-size: 13px;
  line-height: 19.5px;
}
.order-card:focus {
  outline: 2px solid var(--color-primary);
  outline-offset: -1px;
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-primary) 9%, transparent);
}
.order-card--warning {
  --order-accent: #9f5100;
}
.order-card--critical {
  --order-accent: var(--color-danger);
}
.order-card--warning,
.order-card--critical {
  border-color: color-mix(
    in srgb,
    var(--order-accent) 26%,
    var(--color-border)
  );
}
.order-card__attention {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--order-accent);
  font-weight: 600;
}
.order-card__pickup {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.order-card__pickup img {
  width: 14px;
  height: 14px;
}

/* Общей шкалы типографики нет: иерархия имени, суммы и состава ограничена карточкой. */
.order-card__name,
.order-card__total {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
  overflow-wrap: anywhere;
}
.order-card__customer-details,
.order-card__customer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 8px;
  min-width: 0;
  min-height: 36px;
}
.order-card__customer {
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.order-card__customer-name {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.order-card__customer:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.order-card__total {
  margin-inline-start: auto;
  text-align: end;
}
.order-card__actions {
  display: flex;
  gap: 8px;
  padding-top: 4px;
}

/* Кнопки делят ширину карточки; интервалы и подпись ожидания не задают общую сетку приложения. */
.order-card__action {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding-inline: 8px;
  white-space: normal;
}
.order-card__pending {
  margin: 8px 0 0;
  color: var(--color-foreground-muted);
  font-size: 12px;
  line-height: 16px;
}

/* Подробности сохраняют собственные отступы, списки и текстовые уровни без новых токенов темы. */
.order-card__section {
  padding-block: 4px;
  overflow-wrap: anywhere;
}
.order-card__comment {
  /* Тёплая подложка отличает пожелания от статусов и действий заказа. */
  background: #fff4d9;
  border-radius: var(--radius-control);
  margin-block: 4px 8px;
  font-size: 14px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.order-card__comment summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding-inline: 12px 16px;
  border-radius: inherit;
  color: #835214;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.order-card__comment summary::-webkit-details-marker {
  display: none;
}
.order-card__comment summary:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.order-card__comment .order-card__chevron {
  margin-inline-start: auto;
}
.order-card__comment p {
  white-space: pre-wrap;
  margin: -4px 0 0;
  padding: 0 12px 12px 40px;
}
.order-card__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
  margin-top: 4px;
  border-top: 1px solid var(--color-border);
}
.order-card__history {
  display: grid;
  gap: 2px;
  padding-block: 2px 6px;
  overflow-wrap: anywhere;
}
.order-card__history .order-card__history-events {
  gap: 2px;
}
.order-card__disclosure {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
  padding: 0 3px 0 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}
.order-card__disclosure[aria-expanded="true"] {
  color: var(--color-primary);
}
.order-card__chevron {
  width: 6px;
  height: 6px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
}
.order-card__disclosure[aria-expanded="true"] .order-card__chevron,
.order-card__comment[open] .order-card__chevron {
  transform: rotate(225deg);
}
.order-card__detail-copy {
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 13px;
  line-height: 19.5px;
}
.order-card__lines {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.order-card__section .order-card__lines {
  gap: 10px;
}
.order-card__line {
  font-size: 14px;
  line-height: 20px;
}
.order-card__line > .order-card__detail-copy {
  text-wrap: pretty;
}
.order-card__item {
  display: flex;
  align-items: baseline;
  column-gap: 7px;
  font-weight: 600;
}
.order-card__item::after {
  order: 1;
  flex: 1;
  align-self: flex-start;
  height: 2px;
  margin-block-start: 9px;
  background-image: radial-gradient(
    circle,
    color-mix(in srgb, var(--color-foreground-muted) 48%, transparent) 0.65px,
    transparent 0.95px
  );
  background-position: center;
  background-size: 5px 2px;
  background-repeat: space no-repeat;
  content: "";
}
.order-card__item-label {
  min-width: 0;
}
.order-card__price {
  order: 2;
  flex-shrink: 0;
  white-space: nowrap;
}
</style>
