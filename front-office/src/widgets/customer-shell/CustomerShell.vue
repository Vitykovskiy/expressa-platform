<template>
  <main class="customer-shell">
    <ShellNavigation
      ref="navigation"
      :active-destination="props.activeDestination"
      :active-orders-count="props.activeOrdersCount"
      :cart-count="props.cartCount"
      :categories="props.categories"
      :is-authenticated="props.isAuthenticated"
      :selected-category-id="props.selectedCategoryId"
      @navigate="emit('navigate', $event)"
      @select-category="emit('selectCategory', $event)"
      @open-account="emit('openAccount')"
    />

    <section class="customer-shell__content">
      <slot />
    </section>
  </main>
</template>

<script setup lang="ts">
import { useTemplateRef } from "vue";
import ShellNavigation from "./ShellNavigation.vue";
import type {
  AccountNavigationHandle,
  ShellNavigationEmits,
  ShellNavigationProps,
} from "./ShellNavigation.types";

const props = defineProps<ShellNavigationProps>();
const emit = defineEmits<ShellNavigationEmits>();
const navigation = useTemplateRef<AccountNavigationHandle>("navigation");

defineExpose<AccountNavigationHandle>({ getAccountTrigger });

defineSlots<{
  default(): unknown;
}>();

function getAccountTrigger(): HTMLElement | null {
  return navigation.value?.getAccountTrigger() ?? null;
}
</script>

<style scoped lang="scss">
.customer-shell {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100dvh;
  overflow-x: clip;
  padding-block-start: var(--customer-size-shell-header);
  color: var(--customer-text);
  background: var(--customer-background);
  font-family: var(--customer-font-family);
}

.customer-shell__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
}

@media (min-width: 1024px) {
  .customer-shell {
    flex-direction: row;
    overflow-x: visible;
    padding-block-start: 0;
  }

  .customer-shell__content {
    width: auto;
    max-width: var(--customer-size-shell-content);
    margin: 0 auto;
    padding: var(--customer-space-5) var(--customer-space-17);
  }
}
</style>
