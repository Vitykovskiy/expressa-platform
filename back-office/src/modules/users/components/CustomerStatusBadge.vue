<template>
  <OperationsBadge
    :label="props.blocked ? 'Заблокирован' : 'Активен'"
    :tone="props.blocked ? 'rejected' : 'confirmed'"
    :class="{ 'customer-status-badge--blocked': props.blocked }"
  />
</template>

<script setup lang="ts">
import OperationsBadge from "../../../shared/ui/operations/OperationsBadge.vue";

const props = defineProps<{ readonly blocked: boolean }>();
</script>

<style scoped>
.operations-badge.customer-status-badge--blocked {
  color: color-mix(in srgb, var(--color-danger) 90%, var(--color-foreground));
}
</style>
