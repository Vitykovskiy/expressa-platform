<template>
  <img
    v-if="src && !failed"
    class="product-image"
    :class="{ 'product-image--loaded': loaded }"
    :src="src"
    alt=""
    width="1200"
    height="800"
    decoding="async"
    @load="loaded = true"
    @error="failed = true"
  />
</template>

<script setup lang="ts">
import { inject, ref } from "vue";
import { apiClientKey } from "@/shared/api/client";
import { getPublicMenuImageUrl } from "@/shared/api/public-menu.api";
import type { ProductImageProps } from "./ProductImage.types";

const props = defineProps<ProductImageProps>();
const apiClient = inject(apiClientKey);
const src = apiClient ? getPublicMenuImageUrl(apiClient, props.imageId) : null;
const loaded = ref(false);
const failed = ref(false);
</script>

<style scoped>
.product-image {
  display: block;
  width: 100%;
  height: auto;
  /* Leave room for the heading and the first choice above the fixed footer. */
  max-height: clamp(10.5rem, 100svh - 26rem, 26.5rem);
  aspect-ratio: 3 / 2;
  object-fit: cover;
  object-position: 50% 42%;
  opacity: 0;
  transition: opacity var(--customer-duration-fast)
    var(--customer-easing-standard);
}

.product-image--loaded {
  opacity: 1;
}

@media (max-height: 32rem) {
  .product-image {
    max-height: clamp(5rem, 100svh - 16rem, 13rem);
    object-position: 50% 36%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .product-image {
    transition: none;
  }
}
</style>
