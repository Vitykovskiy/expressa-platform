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
    </AppNavigation>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { provide, useTemplateRef } from "vue";
import { OPERATIONS_PAGE_ACCOUNT_ACTIONS } from "../shared/ui/operations/OperationsPageHeader.constants";
import AppNavigation from "./AppNavigation.vue";
import type { AppNavigationProps } from "./AppNavigation.types";
import type {
  AppLayoutHandle,
  AppLayoutEmits,
  AppLayoutSlots,
} from "./AppLayout.types";

defineProps<AppNavigationProps>();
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
@media (max-width: 767px) {
  .quiet-action {
    padding: 8px;
    font-size: 11px;
  }
}
</style>
