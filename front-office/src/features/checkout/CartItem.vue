<template>
  <li
    class="cart-item"
    :data-cart-issue="needsAttention || undefined"
    :tabindex="needsAttention ? -1 : undefined"
    :aria-busy="props.disabled"
    :aria-describedby="needsAttention ? itemStatusId : undefined"
    :aria-label="`Позиция корзины: ${props.item.productName}`"
  >
    <h2 class="cart-item__name">{{ props.item.productName }}</h2>
    <div v-if="showPortion" class="cart-item__details">
      <span class="cart-item__portion">
        {{ props.item.portionLabel }}
        <span v-if="fixedQuantity" class="cart-item__count">{{
          props.item.portionLabel
            ? `× ${props.item.quantity}`
            : `${props.item.quantity} шт.`
        }}</span>
      </span>
    </div>
    <div v-if="!props.pending" class="cart-item__actions">
      <UiIconBtn
        v-if="props.sizeRequired || (!props.unavailable && !props.optionHint)"
        class="cart-item__edit"
        :aria-label="`Настроить напиток ${props.item.productName}`"
        :aria-describedby="props.sizeRequired ? itemStatusId : undefined"
        :disabled="props.disabled"
        @click="emit('editItem', props.item.id)"
      >
        <Pencil :size="18" aria-hidden="true" />
      </UiIconBtn>
      <UiIconBtn
        class="cart-item__remove"
        :aria-label="`Удалить ${props.item.productName}`"
        :disabled="props.disabled"
        @click="emit('removeItem', props.item.id)"
      >
        <Trash2 :size="18" aria-hidden="true" />
      </UiIconBtn>
    </div>
    <p v-if="optionSummary" class="cart-item__options">{{ optionSummary }}</p>
    <p v-if="issue" :id="itemStatusId" class="cart-item__issue" role="status">
      {{ issue }}
    </p>
    <footer
      v-if="!props.unavailable && !props.pending"
      class="cart-item__footer"
    >
      <button
        v-if="props.optionHint"
        type="button"
        class="cart-item__configure"
        :disabled="props.disabled"
        @click="emit('editItem', props.item.id)"
      >
        Выбрать опции <ChevronRight :size="16" aria-hidden="true" />
      </button>
      <p v-else class="cart-item__price">
        <span v-if="props.priceOutdated">Цена до обновления</span>
        <strong data-testid="cart-item-line-total">{{
          formatRubles(calculateCartLineTotal(props.item))
        }}</strong>
      </p>
      <div class="cart-item__quantity" aria-label="Количество">
        <ui-icon-btn
          type="button"
          class="cart-item__quantity-control"
          :aria-label="`Уменьшить количество ${props.item.productName}`"
          :disabled="props.disabled || props.item.quantity === 1"
          @click="
            emit('updateQuantity', props.item.id, props.item.quantity - 1)
          "
        >
          <Minus class="cart-item__quantity-icon" aria-hidden="true" />
        </ui-icon-btn>
        <output class="cart-item__quantity-value" aria-live="polite">{{
          props.item.quantity
        }}</output>
        <ui-icon-btn
          type="button"
          class="cart-item__quantity-control"
          :aria-label="`Увеличить количество ${props.item.productName}`"
          :disabled="
            props.disabled || props.item.quantity >= maximumCartPositionQuantity
          "
          @click="
            emit('updateQuantity', props.item.id, props.item.quantity + 1)
          "
        >
          <Plus class="cart-item__quantity-icon" aria-hidden="true" />
        </ui-icon-btn>
      </div>
    </footer>
  </li>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ChevronRight, Minus, Pencil, Plus, Trash2 } from "lucide-vue-next";
import { maximumCartPositionQuantity } from "@/entities/customer/model/cart.store.constants";
import { calculateCartLineTotal } from "@/entities/customer/model/cart-line-total";
import { formatRubles } from "@/entities/customer/model/money";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import { checkoutMessages } from "./checkout.store.constants";
import type { CartItemEmits, CartItemProps } from "./CartItem.types";

const props = defineProps<CartItemProps>();
const emit = defineEmits<CartItemEmits>();
const itemStatusId = `cart-item-status-${props.item.id}`;
const issue = computed(() => {
  if (props.pending) {
    return null;
  }

  if (props.sizeRequired) {
    return checkoutMessages.chooseSize;
  }

  if (props.unavailable) {
    return "Товар недоступен. Удалите его из корзины.";
  }

  if (props.optionHint) {
    return props.optionHint;
  }

  return props.item.quantity > maximumCartPositionQuantity
    ? checkoutMessages.reducePositionQuantity
    : null;
});
const needsAttention = computed(() => issue.value !== null);
const fixedQuantity = computed(() => props.unavailable || props.pending);
const showPortion = computed(
  () => fixedQuantity.value || Boolean(props.item.portionLabel),
);

const optionSummary = computed(() => {
  const counts = new Map<string, number>();

  for (const { name } of props.item.selectedModifierOptions) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  return Array.from(counts, ([name, count]) => {
    const label = name.charAt(0).toLocaleUpperCase("ru-RU") + name.slice(1);

    return count > 1 ? `${label}\u00a0×${count}` : label;
  }).join("\u00a0· ");
});
</script>

<style scoped>
.cart-item {
  display: grid;
  grid-template-areas:
    "name actions"
    "details details"
    "options options"
    "issue issue"
    "footer footer";
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  column-gap: var(--customer-space-5);
  padding: var(--customer-space-9) 0;
  color: var(--customer-text-on-surface);
  border-bottom: 1px solid var(--customer-border-subtle-on-surface);
}
.cart-item:last-child {
  border-bottom: 0;
}
.cart-item__name {
  grid-area: name;
  min-width: 0;
  margin: 0;
  font-size: var(--customer-font-size-2xl);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
}
.cart-item__details {
  grid-area: details;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--customer-space-6);
  margin-top: var(--customer-space-3);
}
.cart-item__portion {
  overflow-wrap: anywhere;
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-bold);
}
.cart-item__count {
  white-space: nowrap;
}
.cart-item__options {
  grid-area: options;
  margin: var(--customer-space-3) 0 0;
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-body);
  overflow-wrap: anywhere;
  line-height: var(--customer-line-height-body);
  text-wrap: balance;
}
.cart-item[data-cart-issue]:focus {
  outline: none;
}
.cart-item[data-cart-issue]:focus .cart-item__issue {
  box-shadow: inset 3px 0 var(--customer-color-warning);
}
.cart-item[data-cart-issue]:focus-visible {
  outline: 2px solid var(--customer-background);
  outline-offset: -2px;
  border-radius: var(--customer-radius-sm);
}
.cart-item__issue {
  grid-area: issue;
  justify-self: start;
  margin: var(--customer-space-5) 0 0;
  padding: var(--customer-space-4) var(--customer-space-6);
  background: var(--customer-color-warning-surface);
  border-radius: var(--customer-radius-sm);
  overflow-wrap: anywhere;
  text-wrap: balance;
  color: var(--customer-color-warning-text);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
}
.cart-item__configure {
  color: var(--customer-background);
  font-size: var(--customer-font-size-sm);
  display: inline-flex;
  align-items: center;
  gap: var(--customer-space-1);
  min-height: calc(var(--customer-space-12) * 2);
  padding: 0;
  font-weight: var(--customer-font-weight-extrabold);
  text-align: start;
  background: transparent;
  border: 0;
  cursor: pointer;
}
.cart-item__configure svg {
  flex: none;
}
.cart-item__configure:hover {
  text-decoration: underline;
  text-underline-offset: var(--customer-space-2);
}
.cart-item__configure:focus-visible {
  outline: 2px solid var(--customer-background);
  outline-offset: var(--customer-space-1);
}
.cart-item__actions {
  display: flex;
  grid-area: actions;
  justify-content: flex-end;
  margin-block: calc(-1 * var(--customer-space-6));
  margin-inline-end: calc(-1 * var(--customer-space-6));
}
.cart-item__edit,
.cart-item__remove {
  flex: 0 0 calc(var(--customer-space-12) * 2);
  width: calc(var(--customer-space-12) * 2);
  height: calc(var(--customer-space-12) * 2);
  color: var(--customer-text-on-surface);
  background: transparent;
  border: 0;
  border-radius: var(--customer-radius-sm);
}
.cart-item__edit {
  color: var(--customer-background);
}
.cart-item__remove {
  color: var(--customer-color-text-secondary-on-surface);
}
.cart-item__remove:hover:not(:disabled) {
  color: var(--customer-danger);
}
.cart-item__edit:hover:not(:disabled),
.cart-item__remove:hover:not(:disabled) {
  background: var(--customer-surface-info);
}
.cart-item__footer {
  grid-area: footer;
  margin-top: var(--customer-space-7);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
  min-width: 0;
}
.cart-item__price {
  display: grid;
  gap: var(--customer-space-1);
  min-width: 0;
  margin: 0;
}
.cart-item__price span {
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-xs);
}
.cart-item__price strong {
  white-space: nowrap;
  font-size: var(--customer-font-size-2xl);
  font-weight: var(--customer-font-weight-extrabold);
}
.cart-item__quantity {
  margin-inline-start: auto;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  background: var(--customer-surface-info);
  border-radius: var(--customer-radius-sm);
}
.cart-item__quantity-control {
  flex: 0 0 auto;
  width: calc(var(--customer-space-12) * 2);
  height: calc(var(--customer-space-12) * 2);
  color: var(--customer-text-on-surface);
  background: transparent;
  border: 0;
  border-radius: var(--customer-radius-sm);
}
.cart-item__quantity-control:hover:not(:disabled) {
  background: var(--customer-surface-info);
}
.cart-item__quantity-icon {
  width: var(--customer-size-icon-sm);
  height: var(--customer-size-icon-sm);
}
.cart-item__quantity-value {
  display: grid;
  min-width: var(--customer-space-15);
  height: calc(var(--customer-space-12) * 2);
  place-items: center;
  color: var(--customer-text-on-surface);
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
}
@media (max-height: 40rem) {
  .cart-item {
    padding-block: var(--customer-space-7);
  }
  .cart-item__footer {
    margin-top: var(--customer-space-5);
  }
}
@media (min-width: 768px) {
  .cart-item {
    grid-template-areas: "name footer actions" "details footer actions" "options footer actions" "issue issue issue";
    grid-template-columns: minmax(0, 1fr) auto auto;
    column-gap: var(--customer-space-9);
    padding-block: var(--customer-space-13);
  }
  .cart-item__actions {
    margin: 0;
    min-width: calc(var(--customer-space-12) * 4);
  }
  .cart-item__footer {
    margin: 0;
    gap: var(--customer-space-13);
  }
}
</style>
