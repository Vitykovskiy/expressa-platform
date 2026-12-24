<template>
  <div class="illustration" aria-hidden="true">
    <div class="illustration__bar">
      <component :is="example.leading" :size="20" />
      <span>{{ example.caption }}</span>
      <span class="illustration__target">
        <component :is="example.target" :size="20" />
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ToolbarExample } from "./install-hint.types";

defineProps<{ example: ToolbarExample }>();
</script>

<style scoped>
.illustration {
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: var(--customer-surface-account-preference);
  padding: var(--customer-space-8);
  border-radius: var(--customer-radius-md);
}
.illustration::before,
.illustration::after {
  content: "";
  position: absolute;
  width: 55%;
  height: 135%;
  border: 1px solid var(--customer-color-blue-500-10);
  border-radius: var(--customer-radius-round);
  transform: rotate(-18deg);
  right: 3%;
  top: -35%;
}
.illustration::after {
  inset: 10% auto auto 5%;
  transform: rotate(18deg);
}
.illustration__bar {
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
  width: min(100%, 17rem);
  padding: var(--customer-space-4) var(--customer-space-6)
    var(--customer-space-4) var(--customer-space-8);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-md);
  box-shadow: var(--customer-shadow-card);
  font-weight: var(--customer-font-weight-bold);
  font-size: var(--customer-font-size-body);
  text-align: center;
}
.illustration__target {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  padding: var(--customer-space-4);
  background: var(--customer-surface-account);
  border: 2px solid var(--customer-primary);
  border-radius: var(--customer-radius-round);
}
.illustration__target::after {
  content: "";
  position: absolute;
  bottom: calc(-1 * var(--customer-space-3));
  right: calc(-1 * var(--customer-space-4));
  width: var(--customer-space-8);
  height: var(--customer-space-8);
  border-radius: var(--customer-radius-round);
  background: var(--customer-primary);
  border: 2px solid var(--customer-surface);
}
</style>
