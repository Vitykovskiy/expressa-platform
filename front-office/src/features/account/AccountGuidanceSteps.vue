<template>
  <ol class="account-guidance-steps">
    <li v-for="(step, index) in props.steps" :key="index">
      <template v-for="(part, partIndex) in step" :key="partIndex">
        <template v-if="typeof part === 'string'">{{ part }}</template>
        <strong v-else>{{ part.command }}</strong>
      </template>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { GuidanceStep } from "./account-install-guidance.types";

const props = defineProps<{ steps: readonly GuidanceStep[] }>();
</script>

<style scoped>
.account-guidance-steps {
  display: grid;
  gap: var(--customer-space-4);
  margin: 0;
  padding-inline-start: var(--customer-space-10);
  font-size: var(--customer-font-size-body);
  line-height: var(--customer-line-height-body);
}

.account-guidance-steps li::marker {
  color: var(--customer-color-blue-700);
  font-weight: var(--customer-font-weight-extrabold);
}

.account-guidance-steps strong {
  font-weight: var(--customer-font-weight-extrabold);
}
</style>
