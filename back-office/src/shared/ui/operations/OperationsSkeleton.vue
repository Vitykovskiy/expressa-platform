<template>
  <div
    class="operations-skeleton"
    :class="`operations-skeleton--${props.variant}`"
    role="status"
  >
    <span class="d-sr-only">{{ props.label }}</span>
    <div
      v-for="index in props.count"
      :key="index"
      class="operations-skeleton__item"
      aria-hidden="true"
    >
      <span class="operations-skeleton__short" />
      <span class="operations-skeleton__long" />
      <span
        v-if="props.variant === 'cards'"
        class="operations-skeleton__tail"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { OperationsSkeletonProps } from "./OperationsSkeleton.types";

const props = defineProps<OperationsSkeletonProps>();
</script>

<style scoped>
.operations-skeleton {
  display: grid;
  width: 100%;
}
.operations-skeleton__item {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.operations-skeleton__item span {
  display: block;
  height: 12px;
  border-radius: var(--radius-control);
  background: var(--color-border);
}
.operations-skeleton__short {
  width: min(100%, 112px);
}
.operations-skeleton__long {
  width: min(80%, 200px);
}
.operations-skeleton--cards {
  gap: 16px;
}
.operations-skeleton--cards .operations-skeleton__item,
.operations-skeleton--rows {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  background: var(--color-surface);
}
.operations-skeleton--cards .operations-skeleton__item {
  padding: 16px;
}
.operations-skeleton__item .operations-skeleton__tail {
  width: min(100%, 96px);
  height: 32px;
  margin-top: 8px;
}
.operations-skeleton--rows .operations-skeleton__item {
  padding: 16px;
}
.operations-skeleton--rows
  .operations-skeleton__item
  + .operations-skeleton__item {
  border-top: 1px solid var(--color-border);
}
.operations-skeleton--fields {
  gap: 20px;
}
.operations-skeleton--fields .operations-skeleton__long {
  width: 100%;
  height: 40px;
}
@media (min-width: 1024px) {
  .operations-skeleton--cards:has(
    .operations-skeleton__item + .operations-skeleton__item
  ) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
