<template>
  <section class="product-detail" aria-labelledby="product-detail-title">
    <div class="product-detail__context-row">
      <ui-icon-btn type="button" aria-label="Назад" @click="emit('back')">
        <ArrowLeft aria-hidden="true" :size="18" :stroke-width="2.5" />
      </ui-icon-btn>
    </div>
    <div class="product-detail__scroll-area">
      <header class="product-detail__header">
        <product-image
          v-if="product.imageId"
          :key="product.imageId"
          :image-id="product.imageId"
          class="product-detail__image"
        />
        <div class="product-detail__heading">
          <p class="product-detail__eyebrow">
            {{ category.name }}
          </p>
          <h1 id="product-detail-title" class="product-detail__title">
            {{ product.name }}
          </h1>
          <p
            v-if="headerTotal !== null"
            class="product-detail__total"
            aria-live="polite"
          >
            {{ formatRubles(headerTotal) }}
          </p>
        </div>
      </header>

      <div class="product-detail__content">
        <p v-if="description" class="product-detail__description">
          {{ description }}
        </p>
        <p v-if="product.portionLabel" class="product-detail__description">
          {{ product.portionLabel }}
        </p>

        <div v-if="hasOptions" class="product-detail__settings">
          <fieldset
            v-if="priceChoices.length"
            class="product-detail__sizes"
            aria-label="Размер / порция"
          >
            <div class="product-detail__choices">
              <ui-btn
                v-for="choice in priceChoices"
                :key="choice.id"
                class="product-detail__choice"
                type="button"
                :aria-pressed="choice.selected"
                :disabled="choice.disabled"
                @click="selectPriceChoice(choice.id)"
              >
                <span>{{ choice.portionLabel }}</span>
                <span class="product-detail__choice-price">{{
                  formatRubles(choice.price)
                }}</span>
              </ui-btn>
            </div>
          </fieldset>
          <div
            v-for="section in modifierSections"
            :key="section.id"
            class="product-detail__section"
            :class="{ 'product-detail__addons': section.addons }"
          >
            <p v-if="section.addons" class="product-detail__addons-title">
              Добавки
            </p>
            <ProductOptionPicker
              v-for="{ group, selectedIds } in section.groups"
              :key="group.id"
              :group="group"
              :selected="selectedIds"
              :disabled="!canConfigure"
              @select="toggleOption(group.id, $event)"
            />
          </div>
        </div>
      </div>
    </div>

    <p v-if="constraint" class="product-detail__constraint" role="status">
      {{ constraint }}
    </p>
    <footer class="product-detail__footer">
      <div class="product-detail__quantity" aria-label="Количество">
        <ui-icon-btn
          type="button"
          aria-label="Уменьшить количество"
          :disabled="
            !canConfigure ||
            configuration.quantity === minimumProductConfigurationQuantity
          "
          @click="setQuantity(configuration.quantity - 1)"
        >
          <Minus :size="16" :stroke-width="3" aria-hidden="true" />
        </ui-icon-btn>
        <output aria-live="polite">{{ configuration.quantity }}</output>
        <ui-icon-btn
          type="button"
          aria-label="Увеличить количество"
          :disabled="
            !canConfigure ||
            configuration.quantity >= maximumCartPositionQuantity
          "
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
        <span class="product-detail__submit-label">
          <ShoppingCart :size="17" :stroke-width="2.5" aria-hidden="true" />
          {{ actionLabel }}
        </span>
        <span v-if="total !== null" class="product-detail__submit-price">
          {{ formatRubles(total) }}
        </span>
      </ui-btn>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ArrowLeft, Minus, Plus, ShoppingCart } from "lucide-vue-next";
import ProductOptionPicker from "./ProductOptionPicker.vue";
import ProductImage from "./ProductImage.vue";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import { formatRubles } from "@/entities/customer/model/money";
import {
  getProductConfigurationLineTotal,
  getSelectedOptionIds,
  setProductConfigurationQuantity,
} from "@/entities/customer/model/product-configuration";
import { maximumCartPositionQuantity } from "@/entities/customer/model/cart.store.constants";
import { minimumProductConfigurationQuantity } from "@/entities/customer/model/product-configuration.constants";
import {
  mergedCartPosition,
  useCartStore,
} from "@/entities/customer/model/cart.store";
import {
  createProductConfiguration,
  isAddonGroup,
  selectProductConfigurationPriceChoice,
  toCartItemDraft,
  toggleProductConfigurationOption,
} from "./product-configuration";
import type {
  ProductDetailScreenEmits,
  ProductDetailScreenProps,
  ProductOptionSection,
} from "./ProductDetailScreen.types";

const props = defineProps<ProductDetailScreenProps>();

const emit = defineEmits<ProductDetailScreenEmits>();
const cart = useCartStore();

const configuration = ref(
  createProductConfiguration(props.product, props.cartItem),
);
const total = computed(() =>
  getProductConfigurationLineTotal(configuration.value),
);
const headerTotal = computed(
  () =>
    total.value ??
    getProductConfigurationLineTotal(configuration.value, "subtotal"),
);
const canConfigure = computed(
  () => props.product.isAvailable && !props.submitPending,
);
const draft = computed(() => toCartItemDraft(configuration.value));
const constraint = computed(() => {
  if (!props.product.isAvailable) {
    return "Товар временно недоступен";
  }

  if (!draft.value) {
    return null;
  }

  const { quantity } = mergedCartPosition(
    cart.items,
    draft.value,
    props.cartItem?.id,
  );

  if (quantity <= maximumCartPositionQuantity) {
    return null;
  }

  const remaining =
    maximumCartPositionQuantity - (quantity - draft.value.quantity);

  if (remaining <= 0) {
    return `Лимит — ${maximumCartPositionQuantity} шт. Уменьшите количество в корзине или измените состав.`;
  }

  return `Уменьшите количество до ${remaining} шт. Лимит на одну позицию — ${maximumCartPositionQuantity} шт.`;
});
const isValid = computed(() => draft.value !== null && !constraint.value);
const priceChoices = computed(() =>
  props.product.priceChoices.map((choice) => ({
    ...choice,
    selected:
      choice.isAvailable &&
      configuration.value.selectedPriceChoiceId === choice.id,
    disabled: !canConfigure.value || !choice.isAvailable,
  })),
);

const modifierSections = computed(() => {
  const sections: ProductOptionSection[] = [];

  for (const group of configuration.value.product.modifierGroups) {
    if (!group.options.length) {
      continue;
    }

    const addons = isAddonGroup(group);
    const entry = {
      group,
      selectedIds: getSelectedOptionIds(configuration.value, group.id),
    };
    const previous = sections.at(-1);

    // Объединяем только соседние добавки, сохраняя порядок меню.
    if (addons && previous?.addons) {
      previous.groups.push(entry);
    } else {
      sections.push({ id: group.id, addons, groups: [entry] });
    }
  }

  return sections;
});

const hasOptions = computed(
  () => priceChoices.value.length > 0 || modifierSections.value.length > 0,
);
const actionLabel = computed(() => {
  if (
    props.product.modifierGroups.some(
      (group) =>
        getSelectedOptionIds(configuration.value, group.id).length <
        group.minSelect,
    )
  ) {
    return "Выберите опции";
  }

  return props.cartItem ? "Изменить" : "Добавить";
});

const description = computed(() => {
  const text = props.product.description.trim();

  if (!text) {
    return "";
  }

  const normalized = text.toLowerCase();
  const repeatsChoice = configuration.value.product.modifierGroups.some(
    (group) =>
      group.selectionType === "single" &&
      group.displayMode !== "picker" &&
      group.options.length > 1 &&
      group.options
        .map(({ name }) => name.trim())
        .join(" или ")
        .toLowerCase() === normalized,
  );

  return repeatsChoice ? "" : text;
});

watch(
  () => props.product,
  (product) => {
    configuration.value = createProductConfiguration(product, props.cartItem);
  },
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

function submit(): void {
  if (!isValid.value || props.submitPending) {
    return;
  }

  const item = draft.value;

  if (item !== null) {
    emit("submit", item, props.cartItem?.id);
  }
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
.product-detail__scroll-area {
  display: contents;
}
.product-detail__scroll-area:has(.product-detail__image) {
  display: block;
  flex: 1;
  min-height: 0;
  overflow-y: auto;

  .product-detail__content {
    padding-top: var(--customer-space-3);
    overflow-y: visible;
  }
}
.product-detail__header {
  flex: none;
  margin: 0 var(--customer-space-9);
}
.product-detail__heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  column-gap: var(--customer-space-7);
}
.product-detail__header:not(:has(.product-detail__image)) {
  padding: var(--customer-space-9) var(--customer-space-11);
  margin-bottom: var(--customer-space-7);
  background: var(--customer-color-surface-subtle);
  border-radius: var(--customer-radius-xl);
}
.product-detail__header:has(.product-detail__image) {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--customer-radius-xl);
  display: grid;
  align-items: end;
  container-type: inline-size;
  background: var(--customer-color-blue-700);

  &::before {
    content: "";
    grid-area: 1 / 1;
    min-height: clamp(14rem, 78cqi, min(68svh, max(23rem, 65cqi)));
  }

  .product-detail__image {
    position: absolute;
    inset: 0;
    z-index: -1;
    height: 100%;
    max-height: none;
    object-position: 50% 42%;
  }

  .product-detail__heading {
    grid-area: 1 / 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: var(--customer-space-3) var(--customer-space-7);
    padding: clamp(1rem, 5.6cqi, 1.625rem);
    padding-top: 4.625rem;
    margin-top: min(16cqi, 5rem);
    border-radius: 0;
    /* Затемнение растёт вместе с текстом, сохраняя фотографию сверху. */
    background: linear-gradient(
      to top,
      #130d0bf2,
      #21150dbd calc(100% - 4.625rem),
      transparent
    );
  }

  .product-detail__eyebrow {
    display: block;
    grid-column: 1/-1;
    color: #fff3df;
    font-size: 0.6875rem;
    letter-spacing: 0.105em;
    margin: 0;
    font-weight: var(--customer-font-weight-extrabold);
  }
  .product-detail__title,
  .product-detail__total {
    margin: 0;
    line-height: 1.15;
    letter-spacing: -0.035em;
    font-weight: var(--customer-font-weight-extrabold);
  }
  .product-detail__title {
    font-size: clamp(1.4375rem, 8.65cqi, 2.25rem);
    text-wrap: balance;
  }
  .product-detail__total {
    font-size: clamp(1.25rem, 6.95cqi, 1.8125rem);
    white-space: nowrap;
    padding-bottom: 2px;
  }
  @media (max-height: 32rem) {
    &::before {
      min-height: clamp(11.875rem, 52cqi, 69svh);
    }
    .product-detail__heading {
      margin-top: 1.5rem;
    }
  }
}
.product-detail__context-row {
  display: flex;
  flex: none;
  justify-content: flex-start;
  padding: var(--customer-space-7) var(--customer-space-9);
}
.product-detail__eyebrow {
  grid-column: 1 / -1;
  overflow-wrap: anywhere;
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-xs);
  font-weight: var(--customer-font-weight-bold);
  letter-spacing: var(--customer-letter-spacing-overline);
  text-transform: uppercase;
  margin: 0 0 var(--customer-space-3);
}
.product-detail__title {
  margin: 0;
  color: var(--customer-text);
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
  letter-spacing: var(--customer-letter-spacing-tight);
  line-height: var(--customer-line-height-page-heading);
  overflow-wrap: anywhere;
}
.product-detail__total {
  margin: 0;
  white-space: nowrap;
  line-height: var(--customer-line-height-compact);
  font-size: var(--customer-font-size-5xl);
  font-weight: var(--customer-font-weight-black);
}
.product-detail__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--customer-space-3);
  min-height: 0;
  padding: 0 var(--customer-space-9) var(--customer-space-9);
  overflow-y: auto;
}
.product-detail__description {
  margin: 0;
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-semibold);
  line-height: var(--customer-line-height-relaxed);
}
.product-detail__settings {
  --product-label-gap: var(--customer-space-5);
  display: grid;
  gap: var(--customer-space-10);
  margin-top: var(--customer-space-9);
}
.product-detail__scroll-area:not(:has(.product-detail__image))
  .product-detail__settings:first-child {
  margin-top: var(--customer-space-3);
}
.product-detail__section {
  min-width: 0;
}
.product-detail__addons {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--product-label-gap) var(--customer-space-5);
}
.product-detail__addons-title {
  flex-basis: 100%;
  margin: 0;
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
}
.product-detail__sizes {
  min-width: 0;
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
  flex: 1 1 auto;
  /* На широком экране объём и его цена остаются рядом. */
  max-width: min(100%, 12rem);
  justify-content: space-between;
  gap: var(--customer-space-5);
  padding: var(--customer-space-5) var(--customer-space-8);
  color: var(--customer-text);
  background: var(--customer-color-surface-subtle);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
  transition: var(--customer-transition-surface);
}
.product-detail__choice-price {
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-semibold);
  white-space: nowrap;
}
.product-detail__choice:active:not(:disabled) {
  transform: var(--customer-transform-press);
}
.product-detail__choice[aria-pressed="true"] {
  color: var(--customer-background);
  background: var(--customer-surface);
}
.product-detail__quantity .ui-icon-btn:focus-visible,
.product-detail__submit:focus-visible {
  outline: 2px solid var(--customer-color-focus);
  outline-offset: 2px;
}
.product-detail__constraint {
  margin: 0 var(--customer-space-9) var(--customer-space-5);
  padding: var(--customer-space-6) var(--customer-space-7);
  background: var(--customer-surface-control);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-bold);
  text-wrap: balance;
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
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--customer-space-2) var(--customer-space-9);
  min-height: var(--customer-size-control-xl);
  padding: var(--customer-space-5) var(--customer-space-9);
  color: var(--customer-text);
  background: var(--customer-color-action-primary);
  border: 0;
  border-radius: var(--customer-radius);
  font: inherit;
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-black);
  cursor: pointer;
}
.product-detail__submit:disabled:not([aria-busy="true"]) {
  background: var(--customer-color-surface-subtle);
  color: var(--customer-text-secondary-on-brand);
  opacity: 1;
}
.product-detail__submit--add {
  --customer-action-shimmer-delay: -0.45s;
}
.product-detail__submit-label {
  display: inline-flex;
  align-items: center;
  gap: var(--customer-space-4);
  min-width: 0;
  overflow-wrap: anywhere;
}
.product-detail__submit-price {
  white-space: nowrap;
  font-weight: var(--customer-font-weight-bold);
  font-variant-numeric: tabular-nums;
}
@media (max-width: 389px) {
  .product-detail__submit {
    column-gap: var(--customer-space-6);
    padding-inline: var(--customer-space-5);
  }
}
@media (max-width: 359px) {
  .product-detail__choice {
    padding-inline: var(--customer-space-6);
    font-size: var(--customer-font-size-body);
  }
  .product-detail__submit {
    min-width: 0;
    font-size: var(--customer-font-size-body);
  }
  .product-detail__submit :deep(svg) {
    display: none;
  }
}
@media (min-width: 768px) {
  .product-detail__settings {
    gap: var(--customer-space-13);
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
  .product-detail__content,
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
@media (max-height: 52rem) {
  .product-detail__settings {
    --product-label-gap: var(--customer-space-4);
    gap: var(--customer-space-8);
    margin-top: var(--customer-space-7);
  }
  .product-detail__context-row {
    padding-block: var(--customer-space-5);
  }
}
@media (max-height: 40rem) {
  .product-detail__context-row {
    padding-block: var(--customer-space-3);
  }
  .product-detail__header:not(:has(.product-detail__image)) {
    padding-block: var(--customer-space-5);
    margin-bottom: var(--customer-space-3);
  }
  .product-detail__settings {
    --product-label-gap: var(--customer-space-3);
    gap: var(--customer-space-6);
    margin-top: var(--customer-space-3);
  }
  .product-detail__title,
  .product-detail__total {
    font-size: var(--customer-font-size-5xl);
  }
}
@media (max-height: 32rem) {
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
