<template>
  <section class="cart-screen" aria-labelledby="cart-title">
    <header class="cart-screen__header">
      <h1 id="cart-title" class="cart-screen__title">Корзина</h1>
    </header>
    <UiEmptyState
      v-if="items.length === 0"
      message="Пока ничего не добавлено"
      @continue-shopping="emit('continueShopping')"
    >
      <template #icon><ShoppingCart /></template>
    </UiEmptyState>
    <div v-else ref="cartContent" class="cart-screen__content">
      <ul
        ref="itemList"
        class="cart-screen__items"
        aria-label="Позиции в корзине"
      >
        <CartItem
          v-for="item in items"
          :key="item.id"
          :disabled="isEditingLocked"
          :item="item"
          :option-hint="props.optionHints?.get(item.id)"
          :size-required="props.sizeRequiredItemIds?.includes(item.id)"
          :price-outdated="needsReconfirmation"
          :pending="props.itemsLocked"
          :unavailable="unavailableItemIdSet.has(item.id)"
          @edit-item="editItem"
          @remove-item="emit('removeItem', $event)"
          @update-quantity="
            (itemId, quantity) => emit('updateQuantity', itemId, quantity)
          "
        />
      </ul>
      <footer
        class="cart-screen__checkout-footer"
        aria-label="Оформление заказа"
      >
        <div ref="cartNote" class="cart-note">
          <label :for="noteId" class="cart-note__label">
            <MessageSquareText :size="18" aria-hidden="true" />
            Пожелание к заказу
          </label>
          <textarea
            :id="noteId"
            v-model="comment"
            class="cart-note__field"
            placeholder="Например, подпишите стаканы"
            :disabled="isEditingLocked"
            rows="2"
            :maxlength="maximumCommentLength"
            :aria-describedby="
              showCommentCounter ? `${noteId}-count` : undefined
            "
          />
          <span
            v-if="showCommentCounter"
            :id="`${noteId}-count`"
            class="cart-note__count"
          >
            {{ comment.length }} / {{ maximumCommentLength }}
          </span>
        </div>
        <div class="cart-screen__summary">
          <p
            v-if="props.reviewChanges || needsReconfirmation"
            class="cart-screen__change"
            role="status"
          >
            {{
              needsReconfirmation
                ? "Сумма заказа изменилась"
                : "Меню изменилось. Проверьте корзину перед оформлением."
            }}
          </p>
          <p
            class="cart-screen__total"
            :class="{ 'cart-screen__total--partial': partialTotal }"
          >
            <span>{{ totalLabel }}</span>
            <strong>{{
              checkoutTotalRub === null ? "—" : formatRubles(checkoutTotalRub)
            }}</strong>
          </p>
          <p class="cart-screen__payment">Оплата на кассе при получении</p>
        </div>
        <div class="cart-screen__actions">
          <div
            v-if="showIntakeStatus"
            class="cart-screen__closed"
            role="status"
          >
            {{ intakeMessage }}
          </div>
          <UiBtn
            block
            class="cart-screen__checkout"
            :disabled="isCheckoutDisabled"
            :loading="isSubmitting"
            @click="emitCheckout"
            >{{ checkoutLabel }}</UiBtn
          >
        </div>
      </footer>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, useId, useTemplateRef, watch } from "vue";
import { MessageSquareText, ShoppingCart } from "lucide-vue-next";
import {
  commentCounterThreshold,
  maximumCommentLength,
} from "./checkout.store.constants";
import { calculateCartLineTotal } from "@/entities/customer/model/cart-line-total";
import { formatRubles } from "@/entities/customer/model/money";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiEmptyState from "@/shared/ui/customer/empty-state/UiEmptyState.vue";
import CartItem from "./CartItem.vue";
import type { CartScreenEmits, CartScreenProps } from "./CartScreen.types";

const props = defineProps<CartScreenProps>();
const comment = defineModel<string>("comment", { default: "" });
const noteId = useId();
const showCommentCounter = computed(
  () => comment.value.length > commentCounterThreshold,
);
const emit = defineEmits<CartScreenEmits>();
const itemList = useTemplateRef<HTMLUListElement>("itemList");
const cartContent = useTemplateRef<HTMLDivElement>("cartContent");
const cartNote = useTemplateRef<HTMLDivElement>("cartNote");

const unavailableItemIdSet = computed(
  () => new Set(props.unavailableItemIds ?? []),
);
const pricedItems = computed(() =>
  props.items.filter(
    (item) =>
      !unavailableItemIdSet.value.has(item.id) &&
      !props.optionHints?.has(item.id),
  ),
);
const partialTotal = computed(
  () => !props.itemsLocked && pricedItems.value.length < props.items.length,
);
const totalLabel = computed(() => {
  if (props.itemsLocked) {
    return "Итог отправленного заказа";
  }

  if (partialTotal.value) {
    return `Учтено ${pricedItems.value.length} из ${props.items.length}`;
  }

  return "Итого";
});
const checkoutTotalRub = computed(() => {
  if (props.pendingTotal !== undefined) {
    return props.pendingTotal;
  }

  if (
    props.checkoutState === "reconfirmation-required" &&
    !partialTotal.value
  ) {
    return props.reconfirmedTotalRub;
  }

  if (!pricedItems.value.length) {
    return null;
  }

  return pricedItems.value.reduce(
    (sum, item) => sum + calculateCartLineTotal(item),
    0,
  );
});
const isSubmitting = computed(() => props.checkoutState === "submitting");
const isEditingLocked = computed(
  () => isSubmitting.value || props.itemsLocked === true,
);
const isIntakeUnavailable = computed(() => props.acceptsNewOrders === false);
const showIntakeStatus = computed(
  () =>
    isIntakeUnavailable.value &&
    (props.intakeRecovery?.pending !== true ||
      props.intakeRecovery.confirmedClosed),
);
const intakeMessage = computed(() => {
  if (props.intakeRecovery?.confirmedClosed !== false) {
    return "Сейчас не принимаем заказы";
  }

  return "Приём заказов не подтверждён";
});
const needsReconfirmation = computed(
  () => props.checkoutState === "reconfirmation-required",
);
const isCheckoutDisabled = computed(
  () =>
    isSubmitting.value ||
    (isIntakeUnavailable.value &&
      (props.intakeRecovery?.pending === true ||
        unavailableItemIdSet.value.size === 0)),
);
const checkoutLabel = computed(() => {
  if (partialTotal.value) {
    return "Проверить позиции";
  }

  return props.requiresPhoneConfirmation
    ? "Подтвердить телефон"
    : "Оформить заказ";
});

// Клавиатура меняет видимую высоту уже после фокуса, а счётчик — высоту поля.
watch(
  [cartContent, cartNote],
  ([content, note], _previous, onCleanup) => {
    if (!content || !note) {
      return;
    }

    const observer = new ResizeObserver(() => {
      if (note.matches(":focus-within")) {
        note.scrollIntoView({ block: "nearest" });
      }
    });

    observer.observe(content);
    observer.observe(note);
    onCleanup(() => observer.disconnect());
  },
  { flush: "post" },
);

onMounted(() => {
  if (itemList.value !== null) {
    // Браузер ограничивает восстановленное значение при укороченном списке.
    itemList.value.scrollTop = props.listScrollTop ?? 0;
  }
});

function editItem(itemId: string): void {
  if (isEditingLocked.value || itemList.value === null) {
    return;
  }

  emit("editItem", itemId, itemList.value.scrollTop);
}

function emitCheckout(): void {
  if (isCheckoutDisabled.value) {
    return;
  }

  const issue = itemList.value?.querySelector<HTMLElement>("[data-cart-issue]");

  if (issue) {
    issue.focus({ preventScroll: true });
    issue.scrollIntoView({ block: "nearest" });

    return;
  }

  emit("checkout");
}
</script>

<style scoped>
.cart-screen {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--customer-space-9);
  width: 100%;
  max-width: 55rem; /* Ширина области 880px из принятого макета; отдельного токена нет. */
  min-height: 0;
  padding: var(--customer-space-13) var(--customer-space-9)
    max(var(--customer-space-9), env(safe-area-inset-bottom));
  color: var(--customer-text);
}
.cart-screen__header {
  flex: 0 0 auto;
}
.cart-screen__title {
  margin: 0;
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
  line-height: var(--customer-line-height-page-heading);
}
.cart-screen__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--customer-space-9);
  min-height: 0;
}
.cart-screen__items {
  flex: 0 1 auto;
  min-height: 0;
  margin: 0;
  padding: 0 var(--customer-space-9);
  overflow-y: auto;
  overscroll-behavior-x: contain;
  list-style: none;
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-xl);
}
.cart-screen__change {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--customer-color-warning-text);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-bold);
}
.cart-screen__checkout-footer {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--customer-space-7);
  margin-top: auto;
  padding: var(--customer-space-9);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-xl);
}
.cart-note {
  display: grid;
  grid-column: 1 / -1;
  scroll-margin-block: var(--customer-space-7);
  background: var(--customer-surface-info);
  border-radius: var(--customer-radius-md);
}
.cart-note:focus-within {
  outline: 2px solid var(--customer-background);
}
.cart-note__label {
  display: flex;
  align-items: center;
  gap: var(--customer-space-5);
  padding: var(--customer-space-6) var(--customer-space-8) 0;
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-bold);
  cursor: text;
}
.cart-note__label svg {
  color: var(--customer-background);
}
.cart-note__field {
  width: 100%;
  min-width: 0;
  color-scheme: light;
  resize: none;
  background: transparent;
  color: var(--customer-text-on-surface);
  border: 0;
  padding: var(--customer-space-3) var(--customer-space-8)
    var(--customer-space-6);
  font: inherit;
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-semibold);
  line-height: 1.375;
  outline: none;
}
.cart-note__field::placeholder {
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-md);
}
.cart-note:has(:placeholder-shown:not(:focus)) .cart-note__label {
  grid-area: 1 / 1;
  padding-block: var(--customer-space-6);
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-semibold);
}
.cart-note__field:placeholder-shown:not(:focus) {
  grid-area: 1 / 1;
  height: calc(var(--customer-space-12) * 2);
}
.cart-note__field:not(:focus)::placeholder {
  color: transparent;
}
.cart-note__count {
  padding: 0 var(--customer-space-8) var(--customer-space-6);
  color: var(--customer-color-text-secondary-on-surface);
  text-align: right;
  font-size: var(--customer-font-size-xs);
}
.cart-screen__total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-7);
  margin: 0;
  font-size: var(--customer-font-size-3xl);
  font-weight: var(--customer-font-weight-extrabold);
}
.cart-screen__total strong {
  white-space: nowrap;
  font-size: var(--customer-font-size-5xl);
  font-weight: var(--customer-font-weight-extrabold);
}
.cart-screen__total span {
  text-wrap: balance;
}
.cart-screen__total--partial,
.cart-screen__total--partial strong {
  font-size: var(--customer-font-size-lg);
}
.cart-screen__payment {
  margin: 0;
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-sm);
}
.cart-screen__actions {
  display: grid;
  gap: var(--customer-space-5);
}
.cart-screen__closed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-3);
  font-size: var(--customer-font-size-sm);
}
.cart-screen__checkout {
  min-height: var(--customer-size-control-xl);
  color: var(--customer-text);
  background: var(--customer-color-action-primary);
  border-radius: var(--customer-radius-md);
  font-weight: var(--customer-font-weight-extrabold);
}
@media (width < 1024px) {
  .cart-screen:has(.cart-note__field:focus) {
    max-height: calc(
      var(--customer-viewport-height, 100dvh) +
        var(--customer-viewport-top, 0px) - var(--customer-size-shell-header)
    );
  }
  .cart-screen__content:has(.cart-note__field:focus) {
    overflow-y: auto;
  }
  .cart-screen__content:has(.cart-note__field:focus) .cart-screen__items {
    min-height: var(--customer-size-control-xl);
  }
}
@media (min-width: 1024px) {
  .cart-screen {
    padding: var(--customer-space-17) 0 var(--customer-space-13);
  }
  .cart-screen__content {
    flex: 0 1 auto;
    gap: 0;
    background: var(--customer-surface);
    border-radius: var(--customer-radius-xl);
    overflow: clip;
  }
  .cart-screen__items {
    padding-inline: var(--customer-space-13);
    border-radius: 0;
  }
  .cart-screen__checkout-footer {
    /* Блок действий занимает 292 px, как в макете для компьютера. */
    grid-template-columns: minmax(0, 1fr) 18.25rem;
    align-items: center;
    gap: var(--customer-space-9) var(--customer-space-13);
    margin: 0 var(--customer-space-13);
    padding: var(--customer-space-13) 0;
    border-top: 1px solid var(--customer-border-subtle-on-surface);
    border-radius: 0;
  }
  .cart-screen__total strong {
    font-size: var(--customer-font-size-3xl);
  }
}
@media (max-height: 40rem) {
  .cart-screen {
    gap: var(--customer-space-7);
    padding-top: var(--customer-space-7);
  }
  .cart-screen__checkout-footer {
    row-gap: var(--customer-space-5);
    padding-block: var(--customer-space-7);
  }
}
@media (max-height: 35rem) {
  .cart-screen__content {
    overflow-y: auto;
  }
  .cart-screen__items {
    flex: none;
    max-height: 45dvh;
  }
}
</style>
