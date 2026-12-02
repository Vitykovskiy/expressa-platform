<template>
  <section class="product-detail" aria-labelledby="product-detail-title">
    <div class="product-detail__context-row">
      <ui-icon-btn type="button" aria-label="Назад" @click="emit('back')">
        <ArrowLeft aria-hidden="true" :size="18" :stroke-width="2.5" />
      </ui-icon-btn>
    </div>
    <header class="product-detail__header">
      <p class="product-detail__eyebrow">
        {{ category.name }}
      </p>
      <h1 id="product-detail-title" class="product-detail__title">
        {{ product.name }}
      </h1>
      <p v-if="total !== null" class="product-detail__total" aria-live="polite">
        {{ formatRubles(total) }}
      </p>
    </header>

    <div class="product-detail__content">
      <p v-if="description" class="product-detail__description">
        {{ product.description }}
      </p>
      <p v-if="product.portionLabel" class="product-detail__description">
        {{ product.portionLabel }}
      </p>

      <fieldset
        v-if="product.priceChoices?.length"
        class="product-detail__options"
        aria-label="Размер / порция"
      >
        <div class="product-detail__choices">
          <ui-btn
            v-for="choice in product.priceChoices ?? []"
            :key="choice.id"
            class="product-detail__choice product-detail__choice--size"
            :class="{
              'product-detail__choice--selected':
                configuration.selectedPriceChoiceId === choice.id,
              'product-detail__choice--unavailable': !choice.isAvailable,
            }"
            type="button"
            :aria-pressed="configuration.selectedPriceChoiceId === choice.id"
            :disabled="!canConfigure || !choice.isAvailable"
            @click="selectPriceChoice(choice.id)"
          >
            {{ choice.portionLabel }} · {{ formatRubles(choice.price) }}
          </ui-btn>
        </div>
      </fieldset>

      <fieldset
        v-for="group in product.modifierGroups"
        :key="group.id"
        class="product-detail__options"
        :aria-label="group.name"
      >
        <div class="product-detail__choices">
          <ui-btn
            v-for="option in group.options"
            :key="option.id"
            type="button"
            :class="{
              'product-detail__choice--selected': isOptionSelected(
                group.id,
                option.id,
              ),
            }"
            class="product-detail__choice product-detail__choice--addon"
            :aria-pressed="isOptionSelected(group.id, option.id)"
            :disabled="
              !canConfigure ||
              isOptionDisabled(group.id, option.id, option.isAvailable)
            "
            @click="toggleOption(group.id, option.id)"
          >
            {{ option.name }}
            <template v-if="option.priceDelta > 0">
              · {{ formatRubles(option.priceDelta) }}
            </template>
          </ui-btn>
        </div>
      </fieldset>
    </div>

    <footer class="product-detail__footer">
      <div class="product-detail__quantity" aria-label="Количество">
        <ui-icon-btn
          type="button"
          aria-label="Уменьшить количество"
          :disabled="!canConfigure || configuration.quantity === 1"
          @click="setQuantity(configuration.quantity - 1)"
        >
          <Minus :size="16" :stroke-width="3" aria-hidden="true" />
        </ui-icon-btn>
        <output aria-live="polite">{{ configuration.quantity }}</output>
        <ui-icon-btn
          type="button"
          aria-label="Увеличить количество"
          :disabled="!canConfigure"
          @click="setQuantity(configuration.quantity + 1)"
        >
          <Plus :size="16" :stroke-width="3" aria-hidden="true" />
        </ui-icon-btn>
      </div>
      <ui-btn
        type="button"
        class="product-detail__submit"
        :class="{ 'product-detail__submit--add': !props.cartItem }"
        :disabled="!isValid"
        :loading="props.submitPending"
        @click="submit"
      >
        <ShoppingCart :size="17" :stroke-width="2.5" aria-hidden="true" />
        <span class="product-detail__submit-label">
          {{ actionLabel }}
          <template v-if="total !== null">
            · {{ formatRubles(total) }}</template
          >
        </span>
      </ui-btn>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ArrowLeft, Minus, Plus, ShoppingCart } from "lucide-vue-next";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import { formatRubles } from "@/entities/customer/model/money";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import {
  createProductConfiguration,
  getProductConfigurationTotals,
  isProductConfigurationValid,
  selectProductConfigurationPriceChoice,
  setProductConfigurationQuantity,
  toCartItemDraft,
  toggleProductConfigurationOption,
} from "./product-configuration";
import type {
  ProductDetailScreenEmits,
  ProductDetailScreenProps,
} from "./ProductDetailScreen.types";

const props = defineProps<ProductDetailScreenProps>();

const emit = defineEmits<ProductDetailScreenEmits>();
const { notify } = useCustomerNotifications();

const configuration = ref(createInitialConfiguration());
const totals = computed(() =>
  getProductConfigurationTotals(configuration.value),
);
const total = computed(() => totals.value?.lineTotal ?? null);
const canConfigure = computed(
  () => props.product.isAvailable && !props.submitPending,
);
const isValid = computed(
  () =>
    props.product.isAvailable &&
    isProductConfigurationValid(configuration.value),
);
const actionLabel = computed(() => (props.cartItem ? "Изменить" : "Добавить"));
const description = computed(() => props.product.description.trim());

watch(
  () => props.product,
  (product) => {
    configuration.value = createInitialConfiguration(product);
  },
);

watch(
  [() => props.product.id, () => props.product.isAvailable],
  ([, available]) => {
    if (!available) {
      notify("Товар временно недоступен", "warning");
    }
  },
  { immediate: true },
);

function selectPriceChoice(priceChoiceId: string): void {
  configuration.value = selectProductConfigurationPriceChoice(
    configuration.value,
    priceChoiceId,
  );
}

function setQuantity(quantity: number): void {
  configuration.value = setProductConfigurationQuantity(
    configuration.value,
    quantity,
  );
}

function toggleOption(groupId: string, optionId: string): void {
  configuration.value = toggleProductConfigurationOption(
    configuration.value,
    groupId,
    optionId,
  );
}

function isOptionSelected(groupId: string, optionId: string): boolean {
  return (
    configuration.value.selectedModifierGroups
      .find((group) => group.groupId === groupId)
      ?.optionIds.includes(optionId) ?? false
  );
}

function isOptionDisabled(
  groupId: string,
  optionId: string,
  isAvailable: boolean,
): boolean {
  if (!isAvailable) {
    return true;
  }

  const group = configuration.value.product.modifierGroups.find(
    (candidate) => candidate.id === groupId,
  );
  const selected =
    configuration.value.selectedModifierGroups.find(
      (candidate) => candidate.groupId === groupId,
    )?.optionIds ?? [];

  if (group === undefined) {
    return true;
  }

  return (
    !selected.includes(optionId) &&
    group.selectionType === "multiple" &&
    selected.length >= group.maxSelect
  );
}

function submit(): void {
  if (!isValid.value || props.submitPending) {
    return;
  }

  const item = toCartItemDraft(configuration.value);

  if (item !== null) {
    emit("submit", item, props.cartItem?.id);
  }
}

function createInitialConfiguration(product = props.product) {
  const initial = createProductConfiguration(product);
  const cartItem = props.cartItem;

  if (!cartItem || cartItem.productId !== product.id) {
    return initial;
  }

  return {
    ...initial,
    quantity: cartItem.quantity,
    selectedPriceChoiceId:
      cartItem.type === "PRICED"
        ? (cartItem.selectedPriceChoice?.id ?? null)
        : null,
    selectedModifierGroups: initial.selectedModifierGroups.map((group) => ({
      ...group,
      optionIds: cartItem.selectedModifierOptions
        .filter((option) => option.groupId === group.groupId)
        .map((option) => option.id),
    })),
  };
}
</script>

<style scoped lang="scss">
.product-detail {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  min-height: 0;
  color: var(--customer-text);
}
.product-detail__header {
  flex: none;
  padding: var(--customer-spacing-xl);
  margin: var(--customer-space-7) var(--customer-space-9) 0;
  background: var(--customer-color-surface-subtle);
  border-radius: var(--customer-radius-xl);
}
.product-detail__context-row {
  display: flex;
  flex: none;
  justify-content: flex-start;
  padding: var(--customer-space-7) var(--customer-space-9) 0;
}
.product-detail__eyebrow {
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-xs);
  font-weight: var(--customer-font-weight-bold);
  letter-spacing: var(--customer-letter-spacing-overline);
  text-transform: uppercase;
}
.product-detail__eyebrow {
  margin: 0 0 var(--customer-space-5);
}
.product-detail__title {
  margin: 0 0 var(--customer-space-5);
  color: var(--customer-text);
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
  letter-spacing: var(--customer-letter-spacing-tight);
  line-height: var(--customer-line-height-page-heading);
  overflow-wrap: anywhere;
}
.product-detail__total {
  margin: 0;
  font-size: var(--customer-font-size-6xl);
  font-weight: var(--customer-font-weight-black);
}
.product-detail__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--customer-space-11);
  min-height: 0;
  padding: var(--customer-space-13) var(--customer-space-9);
  overflow-y: auto;
}
.product-detail__description {
  margin: 0;
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-semibold);
  line-height: var(--customer-line-height-relaxed);
}
.product-detail__options {
  margin: 0;
  padding: 0;
  border: 0;
}
.product-detail__choices {
  display: flex;
  flex-wrap: wrap;
  gap: var(--customer-space-5);
}
.product-detail__choice {
  padding: var(--customer-space-6) var(--customer-space-9);
  color: var(--customer-text);
  background: var(--customer-color-surface-subtle);
  border: 0;
  border-radius: var(--customer-radius-md);
  font: inherit;
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-extrabold);
  cursor: pointer;
  transition: var(--customer-transition-transform);
}
.product-detail__choice--size {
  overflow-wrap: anywhere;
  min-width: var(--customer-size-control-xl);
  padding: var(--customer-space-8) var(--customer-space-9);
}
.product-detail__choice--addon {
  padding: var(--customer-space-5) var(--customer-space-8);
}
.product-detail__choice:active {
  transform: var(--customer-transform-press);
}
.product-detail__choice:focus-visible,
.product-detail__quantity .ui-icon-btn:focus-visible,
.product-detail__submit:focus-visible {
  outline: 2px solid var(--customer-color-focus);
  outline-offset: 2px;
}
.product-detail__choice--selected {
  color: var(--customer-background);
  background: var(--customer-surface);
}
.product-detail__footer {
  display: flex;
  flex: none;
  gap: var(--customer-space-7);
  padding: var(--customer-space-9);
  padding-bottom: max(
    var(--customer-space-9),
    env(safe-area-inset-bottom, var(--customer-space-9))
  );
  background: var(--customer-background);
  border-top: 1px solid var(--customer-border);
}
.product-detail__quantity {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0;
  overflow: hidden;
  padding: var(--customer-space-2);
  background: var(--customer-color-surface-subtle);
  border-radius: var(--customer-radius);
}
.product-detail__quantity .ui-icon-btn,
.product-detail__quantity output {
  display: grid;
  width: 44px;
  min-width: 44px;
  height: 44px;
  place-items: center;
  color: var(--customer-text);
  background: transparent;
  border: 0;
  font: inherit;
  font-size: var(--customer-font-size-xl);
  font-weight: var(--customer-font-weight-black);
}
.product-detail__quantity .ui-icon-btn {
  min-height: var(--customer-size-control-md);
  border-radius: var(--customer-radius-round);
  cursor: pointer;
}
.product-detail__quantity output {
  width: 1.75rem;
  min-width: 1.75rem;
}
.product-detail__submit {
  display: inline-flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: var(--customer-space-4);
  min-height: var(--customer-size-control-xl);
  padding: var(--customer-space-5) var(--customer-space-9);
  color: var(--customer-text);
  background: var(--customer-primary);
  border: 0;
  border-radius: var(--customer-radius);
  font: inherit;
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-black);
  cursor: pointer;
}
.product-detail__submit--add {
  --customer-action-shimmer-delay: -0.45s;
}
.product-detail__submit-label {
  min-width: 0;
  overflow-wrap: anywhere;
}
@media (max-width: 359px) and (height > 32rem) {
  .product-detail__footer {
    flex-direction: column;
  }
  .product-detail__quantity {
    align-self: flex-start;
  }
  .product-detail__submit {
    width: 100%;
  }
}
@media (min-width: 1024px) {
  .product-detail__header,
  .product-detail__content,
  .product-detail__footer,
  .product-detail__context-row {
    width: min(100%, var(--customer-size-content-detail));
    margin-right: 0;
    margin-left: 0;
  }
  .product-detail__header {
    padding: var(--customer-spacing-xl);
  }
  .product-detail__context-row {
    padding-right: 0;
    padding-left: 0;
  }
  .product-detail__footer {
    margin-bottom: var(--customer-space-13);
    padding: var(--customer-space-9) 0;
    background: transparent;
    border-top: 0;
  }
}
@media (max-height: 32rem) {
  .product-detail__context-row {
    padding-top: var(--customer-space-5);
  }
  .product-detail__header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--customer-space-7);
    margin-top: var(--customer-space-5);
    padding: var(--customer-space-7) var(--customer-space-9);
  }
  .product-detail__eyebrow {
    display: none;
  }
  .product-detail__title,
  .product-detail__total {
    margin: 0;
    font-size: var(--customer-font-size-3xl);
  }
  .product-detail__content {
    padding-block: var(--customer-space-5);
  }
  .product-detail__footer {
    margin-bottom: 0;
  }
  .product-detail__submit {
    min-width: 0;
  }
  .product-detail__submit :deep(svg) {
    flex: none;
  }
}
</style>
