<template>
  <header class="operations-page-header">
    <h1 ref="heading" class="operations-page-header__title" tabindex="-1">
      {{ props.title }}
    </h1>
    <div
      v-if="account || $slots.actions"
      class="operations-page-header__actions"
    >
      <OperationsAccountControl
        v-if="account"
        class="operations-page-header__account"
        :name="account.name"
        @open="account.showAccount"
      />
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { inject, useTemplateRef } from "vue";
import OperationsAccountControl from "./OperationsAccountControl.vue";
import { OPERATIONS_PAGE_ACCOUNT_ACTIONS } from "./OperationsPageHeader.constants";
import type {
  OperationsPageHeaderHandle,
  OperationsPageHeaderProps,
} from "./OperationsPageHeader.types";

const props = defineProps<OperationsPageHeaderProps>();
const account = inject(OPERATIONS_PAGE_ACCOUNT_ACTIONS, undefined);
const heading = useTemplateRef<globalThis.HTMLHeadingElement>("heading");

function focusHeading() {
  heading.value?.focus({ preventScroll: true });
}

defineExpose<OperationsPageHeaderHandle>({ focusHeading });
</script>

<style scoped>
.operations-page-header {
  display: flex;
  flex-shrink: 0;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  color: var(--color-foreground);
}
.operations-page-header__title {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  outline: none;
  font-size: 24px;
  font-weight: 700;
  line-height: 32px;
}
.operations-page-header__actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: flex-end;
}
.operations-page-header__actions > .operations-page-header__account {
  display: none;
}
@media (max-width: 767px) {
  .operations-page-header {
    align-items: center;
    min-height: 52px;
    padding: 4px 16px;
    background: var(--color-surface);
  }
  .operations-page-header__title {
    flex-shrink: 0;
    max-width: 50%;
    font-size: 18px;
    font-weight: 600;
    line-height: 28px;
  }
  .operations-page-header__actions {
    flex-shrink: 1;
    gap: 4px;
    min-width: 0;
    margin-inline-end: -8px;
  }
  .operations-page-header__actions > .operations-page-header__account {
    display: flex;
    max-width: 168px;
  }
}
</style>
