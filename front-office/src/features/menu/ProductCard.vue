<template>
  <ui-btn
    type="button"
    class="product-card"
    :class="{ 'product-card--unavailable': !props.product.isAvailable }"
    stacked
    variant="text"
    :disabled="!props.product.isAvailable"
    :aria-describedby="descriptionId"
    @click="emit('select', props.product.id)"
  >
    <span class="product-card__info">
      <span class="product-card__name">{{ props.product.name }}</span>
      <span
        v-if="description"
        :id="descriptionId"
        class="product-card__description"
        :class="{
          'product-card__description--unavailable': !props.product.isAvailable,
        }"
      >
        {{ description }}
      </span>
    </span>
    <span
      v-if="props.product.isAvailable"
      class="product-card__prices"
      :class="{
        'product-card__prices--without-description': !description,
      }"
    >
      <template v-if="props.product.priceChoices?.length">
        <span
          v-for="choice in props.product.priceChoices ?? []"
          :key="choice.id"
          class="product-card__price"
          :class="{ 'product-card__price--unavailable': !choice.isAvailable }"
          >{{ choice.portionLabel }} · {{ formatRubles(choice.price) }}</span
        >
      </template>
      <span v-else class="product-card__price">
        {{ props.product.portionLabel ? `${props.product.portionLabel} · ` : ""
        }}{{ formatRubles(props.product.price ?? 0) }}
      </span>
    </span>
    <span
      v-if="!props.product.isAvailable"
      class="product-card__unavailable-veil"
      aria-hidden="true"
    />
  </ui-btn>
</template>

<script setup lang="ts">
import { computed } from "vue";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import { formatRubles } from "@/entities/customer/model/money";
import { PRODUCT_CARD_UNAVAILABLE_DESCRIPTION } from "./ProductCard.constants";
import type { ProductCardEmits, ProductCardProps } from "./ProductCard.types";

const props = defineProps<ProductCardProps>();
const emit = defineEmits<ProductCardEmits>();
const description = computed(() =>
  props.product.isAvailable
    ? props.product.description.trim()
    : PRODUCT_CARD_UNAVAILABLE_DESCRIPTION,
);
const descriptionId = computed(() =>
  props.product.isAvailable
    ? undefined
    : `product-card-${props.product.id}-description`,
);
</script>
<style scoped lang="scss">
.product-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  width: 100%;
  height: 100%;
  min-height: 44px;
  padding: var(--customer-space-10) var(--customer-space-11);
  color: var(--customer-text-on-surface);
  text-align: left;
  background: var(--customer-surface);
  border: 0;
  border-radius: var(--customer-radius);
  box-shadow: var(--customer-shadow-card-raised);
  overflow: hidden;
  position: relative;
}
.product-card:disabled {
  --customer-state-disabled-opacity: 1;
  box-shadow: none;
}
.product-card__name,
.product-card__description {
  display: block;
}
.product-card__description.product-card__description--unavailable {
  position: relative;
  z-index: 2;
  color: var(--customer-text-on-surface);
}
.product-card__info {
  display: grid;
  gap: var(--customer-space-2);
  min-width: 0;
}
.product-card__name {
  font-size: var(--customer-font-size-xl);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-compact);
}
.product-card__description {
  color: var(--customer-color-text-muted-on-surface);
  margin-bottom: var(--customer-space-7);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-semibold);
  line-height: 1.5;
}
.product-card__prices {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--customer-space-4);
  justify-content: flex-start;
  width: 100%;
  margin-top: auto;
}
.product-card__prices--without-description {
  margin-top: var(--customer-space-7);
}
@media (min-width: 1024px) {
  .product-card__prices--without-description {
    margin-top: auto;
  }
}
.product-card__unavailable-veil {
  position: absolute;
  z-index: 1;
  inset: 0;
  background: color-mix(in srgb, var(--customer-surface) 45%, transparent);
  pointer-events: none;
}
.product-card__price {
  overflow-wrap: anywhere;
  padding: var(--customer-space-3) var(--customer-space-7);
  color: var(--customer-background);
  background: var(--customer-color-info-surface);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-xs);
  font-weight: var(--customer-font-weight-bold);
  line-height: 1.5;
}
.product-card__price--unavailable {
  opacity: 0.45;
}
</style>
