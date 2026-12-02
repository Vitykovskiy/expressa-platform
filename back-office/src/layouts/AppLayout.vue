<template>
  <div class="staff-workspace">
    <AppNavigation
      :administrator="administrator"
      :section="section"
      :navigation="navigation"
    >
      <template #actions
        ><button
          class="quiet-action"
          type="button"
          @click="emit('showAccount', $event)"
        >
          Аккаунт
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
import { provide } from "vue";
import { OPERATIONS_PAGE_ACCOUNT_ACTIONS } from "../shared/ui/operations/OperationsPageHeader.constants";
import AppNavigation from "./AppNavigation.vue";
import type {
  AppLayoutProps,
  AppLayoutEmits,
  AppLayoutSlots,
} from "./AppLayout.types";

defineProps<AppLayoutProps>();
const emit = defineEmits<AppLayoutEmits>();

defineSlots<AppLayoutSlots>();

provide(OPERATIONS_PAGE_ACCOUNT_ACTIONS, {
  showAccount: (event) => emit("showAccount", event),
});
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
