<template>
  <section class="menu-page">
    <div
      v-if="isLoading"
      class="menu-page__loading"
      aria-label="Загрузка меню"
      role="status"
    >
      <h1>Меню</h1>
      <div class="menu-page__skeletons">
        <UiSkeleton v-for="index in 4" :key="index" />
      </div>
    </div>
    <MenuRootScreen v-else-if="menuStore.status === 'error'" :categories="[]" />
    <template v-else-if="menuStore.menu">
      <p
        v-if="!menuStore.menu.acceptsNewOrders"
        class="menu-page__notice"
        role="status"
      >
        Новые заказы временно не принимаются
      </p>
      <menu-flow
        :menu="menuStore.menu"
        :menu-shell-command="props.menuShellCommand"
        @menu-screen-change="emit('menuScreenChange', $event)"
        @menu-shell-command-ack="emit('menuShellCommandAck', $event)"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import MenuFlow from "@/features/menu/MenuFlow.vue";
import MenuRootScreen from "@/features/menu/MenuRootScreen.vue";
import type {
  MenuFlowScreen,
  MenuShellCommand,
} from "@/features/menu/MenuFlow.types";
import { useMenuStore } from "@/entities/customer/model/menu.store";
import UiSkeleton from "@/shared/ui/customer/skeleton/UiSkeleton.vue";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";

const menuStore = useMenuStore();
const { notify } = useCustomerNotifications();
const props = defineProps<{
  menuShellCommand?: MenuShellCommand | null;
  menuScreen?: MenuFlowScreen;
}>();
const emit = defineEmits<{
  menuScreenChange: [screen: MenuFlowScreen];
  menuShellCommandAck: [requestId: number];
}>();
const isLoading = computed(
  () => menuStore.status === "idle" || menuStore.status === "loading",
);

onMounted(() => {
  void menuStore.load();
});

watch(
  () => menuStore.status,
  (status) => {
    if (status === "error" && menuStore.errorMessage) {
      notify(menuStore.errorMessage);
    }
  },
);
</script>

<style scoped lang="scss">
.menu-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.menu-page__loading {
  display: flex;
  flex: 0 1 auto;
  flex-direction: column;
  min-height: 0;
  padding: var(--customer-space-11) var(--customer-space-9);
}

.menu-page__loading h1 {
  flex: none;
  margin-bottom: var(--customer-space-11);
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
}

.menu-page__skeletons {
  --customer-skeleton-height: var(--customer-size-control-xl);

  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: var(--customer-space-8);
  overflow-y: auto;
}

.menu-page__notice {
  flex: none;
  margin: var(--customer-space-7) var(--customer-space-9) 0;
  padding: var(--customer-space-6) var(--customer-space-8);
  color: var(--customer-text-on-surface);
  background: var(--customer-color-warning-surface);
  border-radius: var(--customer-radius);
  font-weight: var(--customer-font-weight-bold);
}
</style>
