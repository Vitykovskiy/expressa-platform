<template>
  <article
    :id="props.order.id"
    class="order-card"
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
        <span>{{ props.order.createdLabel }}</span>
        <span class="order-card__pickup">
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
      <template v-else>
        <h2 class="order-card__name">{{ props.order.customerName }}</h2>
        <p class="order-card__detail-copy">{{ props.order.customerPhone }}</p>
      </template>
    </header>
    <section class="order-card__section" aria-label="Состав заказа">
      <button
        class="order-card__disclosure"
        type="button"
        :aria-expanded="compositionOpen"
        :aria-controls="`${props.order.id}-composition`"
        @click="compositionOpen = !compositionOpen"
      >
        Состав
        <span class="order-card__chevron" aria-hidden="true" />
      </button>
      <div :id="`${props.order.id}-composition`">
        <ul
          class="order-card__lines"
          :class="{ 'order-card__lines--preview': !compositionOpen }"
          aria-label="Сохранённый состав"
        >
          <li
            v-for="line in visibleLines"
            :key="line.key"
            class="order-card__line"
          >
            <div class="order-card__item">
              <span class="order-card__item-label">{{ line.label }}</span>
              <span class="order-card__price">{{ line.total }}</span>
            </div>
            <p
              v-if="compositionOpen && line.modifiers"
              class="order-card__detail-copy"
            >
              {{ line.modifiers }}
            </p>
          </li>
        </ul>
        <p
          v-if="
            !compositionOpen &&
            props.order.lines.length > ORDER_PREVIEW_LINE_COUNT
          "
          class="order-card__more"
        >
          …
        </p>
      </div>
    </section>
    <p class="order-card__total">{{ props.order.totalLabel }}</p>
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
    <section class="order-card__section" aria-label="История заказа">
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
      <div v-show="statusesOpen" :id="`${props.order.id}-statuses`">
        <ol class="order-card__lines">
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
      </div>
    </section>
  </article>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import OperationsBadge from "../../../shared/ui/operations/OperationsBadge.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import { ORDER_CANCEL_ACTION_LABEL } from "../orders.constants";
import {
  ORDER_CLOCK_ICON,
  ORDER_PREVIEW_LINE_COUNT,
  ORDER_STAGE_LABELS,
} from "./OrderCard.constants";
import type { OrderCardProps, OrderCardEmits } from "./OrderCard.types";

const props = defineProps<OrderCardProps>();
const emit = defineEmits<OrderCardEmits>();
const compositionOpen = ref(props.linked);
const statusesOpen = ref(false);

watch(
  () => props.linked,
  (linked) => {
    compositionOpen.value = linked;
  },
);

const stageLabel = computed(() => ORDER_STAGE_LABELS[props.order.stage]);
const unavailable = computed(() => props.disabled || props.pending);
const visibleLines = computed(() =>
  compositionOpen.value
    ? props.order.lines
    : props.order.lines.slice(0, ORDER_PREVIEW_LINE_COUNT),
);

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
  padding: 16px;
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
  gap: 6px;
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
.order-card__customer {
  display: grid;
  min-width: 0;
  min-height: 44px;
  justify-self: start;
  align-content: center;
  gap: 2px;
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
  margin-top: 12px;
}
.order-card__actions {
  display: flex;
  gap: 8px;
  padding-top: 12px;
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
  margin-top: 12px;
  border-top: 1px solid var(--color-border);
  overflow-wrap: anywhere;
}
.order-card__disclosure {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 44px;
  padding: 0 3px 0 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.order-card__chevron {
  width: 8px;
  height: 8px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(45deg);
}
.order-card__disclosure[aria-expanded="true"] .order-card__chevron {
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
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.order-card__line,
.order-card__more {
  font-size: 14px;
  line-height: 20px;
}
.order-card__item {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}
.order-card__item-label {
  min-width: 0;
}
.order-card__lines--preview .order-card__item-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.order-card__price {
  flex-shrink: 0;
  white-space: nowrap;
}
.order-card__more {
  margin: 6px 0 0;
}
</style>
