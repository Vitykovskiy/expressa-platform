<template>
  <section
    v-if="preparing"
    class="cart-editor-state"
    aria-busy="true"
    aria-label="Обновляем товар"
  >
    <UiSkeleton class="cart-editor-skeleton__back" />
    <UiSkeleton class="cart-editor-skeleton__title" />
    <UiSkeleton class="cart-editor-skeleton__options" />
  </section>
  <section v-else-if="menuStore.status === 'error'" class="cart-editor-error">
    <button
      type="button"
      class="cart-editor-error__back"
      @click="emit('cancel')"
    >
      <ArrowLeft :size="20" aria-hidden="true" /> В корзину
    </button>
    <h1 class="cart-editor-error__title">Напиток</h1>
    <UiReadError
      class="cart-editor-error__surface"
      message="Не удалось загрузить напиток"
      on-surface
      @refresh="loadProduct"
    />
  </section>
  <ProductDetailScreen
    v-else-if="editableProduct"
    :category="editableProduct.category"
    :product="editableProduct.product"
    :cart-item="props.item"
    @back="emit('cancel')"
    @submit="emit('save', $event)"
  />
  <section v-else class="cart-editor-state" role="status">
    <h1 class="cart-editor-error__title">{{ props.item.productName }}</h1>
    <UiBtn type="button" disabled>Изменить</UiBtn>
    <UiBtn type="button" @click="emit('cancel')">Вернуться в корзину</UiBtn>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef } from "vue";
import { ArrowLeft } from "lucide-vue-next";
import { useMenuStore } from "@/entities/customer/model/menu.store";
import ProductDetailScreen from "@/features/menu/ProductDetailScreen.vue";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import UiReadError from "@/shared/ui/customer/read-error/UiReadError.vue";
import UiSkeleton from "@/shared/ui/customer/skeleton/UiSkeleton.vue";
import { checkoutMessages } from "./checkout.store.constants";
import type {
  CartScreenEditorEmits,
  CartScreenEditorProps,
} from "./CartScreenEditor.types";

const props = defineProps<CartScreenEditorProps>();
const emit = defineEmits<CartScreenEditorEmits>();
const menuStore = useMenuStore();
const preparing = shallowRef(true);
const { notify } = useCustomerNotifications();
let mounted = true;

const editableProduct = computed(() => {
  for (const category of menuStore.menu?.categories ?? []) {
    const product = category.products.find(
      (candidate) => candidate.id === props.item.productId,
    );

    if (product !== undefined) {
      return { category, product };
    }
  }

  return null;
});

onMounted(() => {
  void loadProduct();
});

onUnmounted(() => {
  mounted = false;
});

async function loadProduct(): Promise<void> {
  preparing.value = true;
  await menuStore.load(true);
  if (!mounted) {
    return;
  }

  preparing.value = false;
  if (menuStore.status === "ready" && editableProduct.value === null) {
    notify(checkoutMessages.productUnavailable, "warning");
  }
}
</script>

<style scoped>
.cart-editor-state {
  display: grid;
  align-content: start;
  justify-items: start;
  gap: var(--customer-space-7);
  min-height: 0;
  padding: var(--customer-space-13) var(--customer-space-9);
  overflow-y: auto;
  color: var(--customer-text);
}

.cart-editor-skeleton__back {
  width: var(--customer-size-control-lg);
  height: var(--customer-size-control-lg);
}

.cart-editor-skeleton__title,
.cart-editor-skeleton__options {
  width: 100%;
  height: var(--customer-size-control-xl);
}

.cart-editor-skeleton__title {
  height: calc(var(--customer-size-control-xl) * 2);
}

.cart-editor-state p {
  margin: 0;
}

.cart-editor-state .ui-btn {
  padding: 0 var(--customer-space-8);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-sm);
}

.cart-editor-error {
  display: grid;
  align-content: start;
  gap: var(--customer-space-9);
  width: 100%;
  max-width: 55rem; /* Ширина 880px из принятого макета; отдельного токена нет. */
  min-height: 0;
  padding: var(--customer-space-9);
  overflow-y: auto;
}
.cart-editor-error__back {
  display: flex;
  align-items: center;
  justify-self: start;
  gap: var(--customer-space-5);
  min-height: calc(var(--customer-space-12) * 2);
  color: var(--customer-text);
  background: transparent;
  border: 0;
  font: inherit;
  font-weight: var(--customer-font-weight-bold);
  cursor: pointer;
}
.cart-editor-error__title {
  margin: 0;
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
}
.cart-editor-error__surface {
  border-radius: var(--customer-radius-xl);
}
@media (min-width: 1024px) {
  .cart-editor-error {
    padding: var(--customer-space-17) 0;
  }
}
</style>
