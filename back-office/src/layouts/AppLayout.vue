<template>
  <div class="staff-workspace">
    <AppNavigation
      :administrator="administrator"
      :section="section"
      :navigation="navigation"
      @logout="emit('logout')"
    >
      <template #actions
        ><button
          v-if="!administrator"
          class="quiet-action"
          type="button"
          @click="emit('showNotifications')"
        >
          Уведомления
        </button></template
      >
      <template #selection
        ><div v-if="notificationOrder" role="status" aria-live="polite">
          <p class="selection-message">{{ notificationMessage }}</p>
          <button
            class="quiet-action"
            type="button"
            :disabled="navigationBusy"
            @click="emit('openNotification')"
          >
            Открыть выбранный заказ
          </button>
        </div></template
      >
    </AppNavigation>
    <div
      v-if="notificationOrder"
      class="mobile-selection"
      role="status"
      aria-live="polite"
    >
      <p class="selection-message">{{ notificationMessage }}</p>
      <button
        class="quiet-action"
        type="button"
        :disabled="navigationBusy"
        @click="emit('openNotification')"
      >
        Открыть выбранный заказ
      </button>
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed, provide } from "vue";
import { OPERATIONS_PAGE_ACCOUNT_ACTIONS } from "../shared/ui/operations/OperationsPageHeader.constants";
import AppNavigation from "./AppNavigation.vue";
import type {
  AppLayoutProps,
  AppLayoutEmits,
  AppLayoutSlots,
} from "./AppLayout.types";

const props = defineProps<AppLayoutProps>();
const emit = defineEmits<AppLayoutEmits>();

defineSlots<AppLayoutSlots>();

const account = computed(() => ({
  logout: () => emit("logout"),
  showNotifications: props.administrator
    ? null
    : () => emit("showNotifications"),
}));

provide(OPERATIONS_PAGE_ACCOUNT_ACTIONS, account);
</script>

<style scoped>
.staff-workspace {
  display: flex;
  width: 100%;
  height: 100dvh;
  min-width: 0;
}
.quiet-action {
  border: 0;
  padding: 12px;
  background: transparent;
  color: var(--color-foreground-muted);
  font-size: 13px;
  line-height: 19.5px;
  cursor: pointer;
}
.mobile-selection {
  display: none;
}
.selection-message {
  margin: 0;
  padding: 8px 12px 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--color-foreground-muted);
}
@media (max-width: 767px) {
  .mobile-selection {
    position: fixed;
    display: block;
    z-index: 4;
    bottom: 60px;
    right: 0;
    background: var(--color-surface);
  }
  .quiet-action {
    padding: 8px;
    font-size: 11px;
  }
}
</style>
