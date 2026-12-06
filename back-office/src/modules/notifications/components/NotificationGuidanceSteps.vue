<template>
  <ol class="notification-guidance-steps">
    <li v-for="(step, index) in props.steps" :key="index">
      <template v-for="(part, partIndex) in step" :key="partIndex">
        <template v-if="typeof part === 'string'">{{ part }}</template>
        <strong v-else>{{ part.command }}</strong>
      </template>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { GuidanceStep } from "../notification-account-guidance.types";

const props = defineProps<{ steps: readonly GuidanceStep[] }>();
</script>

<style scoped>
.notification-guidance-steps {
  display: grid;
  gap: 6px;
  margin: 0;
  padding-inline-start: 20px;
  font-size: 14px;
  line-height: 20px;
}

.notification-guidance-steps li::marker {
  font-weight: 600;
}
</style>
