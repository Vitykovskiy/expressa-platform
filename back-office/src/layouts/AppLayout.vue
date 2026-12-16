<template>
  <div ref="workspace" class="staff-workspace">
    <AppNavigation
      :administrator="administrator"
      :section="section"
      :navigation="navigation"
    >
      <template #actions>
        <OperationsAccountControl
          :name="staffName"
          @open="emit('showAccount', $event)"
        />
      </template>
    </AppNavigation>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { provide, useTemplateRef } from "vue";
import OperationsAccountControl from "../shared/ui/operations/OperationsAccountControl.vue";
import { OPERATIONS_PAGE_ACCOUNT_ACTIONS } from "../shared/ui/operations/OperationsPageHeader.constants";
import AppNavigation from "./AppNavigation.vue";
import type {
  AppLayoutHandle,
  AppLayoutEmits,
  AppLayoutProps,
  AppLayoutSlots,
} from "./AppLayout.types";

const props = defineProps<AppLayoutProps>();
const emit = defineEmits<AppLayoutEmits>();

defineSlots<AppLayoutSlots>();

const workspace = useTemplateRef<globalThis.HTMLDivElement>("workspace");

provide(OPERATIONS_PAGE_ACCOUNT_ACTIONS, {
  get name() {
    return props.staffName;
  },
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
</style>
