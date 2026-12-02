<template>
  <div class="auth-pending">
    <OperationsSkeleton label="Проверяем доступ" variant="fields" :count="2" />
  </div>
</template>

<script setup lang="ts">
import OperationsSkeleton from "../../../shared/ui/operations/OperationsSkeleton.vue";
</script>

<style scoped>
.auth-pending {
  width: min(360px, 100%);
  padding: 32px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  background: var(--color-surface);
}
</style>
