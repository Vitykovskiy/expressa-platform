<template>
  <div ref="workspace" class="staff-workspace">
    <AppNavigation
      :administrator="administrator"
      :section="section"
      :navigation="navigation"
    >
      <template #actions
        ><button
          class="quiet-action account-trigger"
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
import { provide, useTemplateRef } from "vue";
import { OPERATIONS_PAGE_ACCOUNT_ACTIONS } from "../shared/ui/operations/OperationsPageHeader.constants";
import AppNavigation from "./AppNavigation.vue";
import type {
  AppLayoutHandle,
  AppLayoutProps,
  AppLayoutEmits,
  AppLayoutSlots,
} from "./AppLayout.types";

defineProps<AppLayoutProps>();
const emit = defineEmits<AppLayoutEmits>();

defineSlots<AppLayoutSlots>();

const workspace = useTemplateRef<globalThis.HTMLDivElement>("workspace");

provide(OPERATIONS_PAGE_ACCOUNT_ACTIONS, {
  showAccount: (event) => emit("showAccount", event),
});

function focusAccountTrigger(opener: globalThis.HTMLButtonElement | null) {
  if (opener && opener.getClientRects().length > 0) {
    opener.focus({ preventScroll: true });

    return;
  }

  // При смене раскладки исходная кнопка скрыта, а другая становится видимой.
  const triggers =
    workspace.value?.querySelectorAll<globalThis.HTMLButtonElement>(
      ".account-trigger",
    );
  const visibleTrigger = Array.from(triggers ?? []).find(
    (trigger) => trigger.getClientRects().length > 0,
  );

  visibleTrigger?.focus({ preventScroll: true });
}

defineExpose<AppLayoutHandle>({ focusAccountTrigger });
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
