<template>
  <button
    class="operations-account account-trigger"
    type="button"
    :aria-label="`${displayName} — открыть настройки аккаунта`"
    :title="displayName"
    aria-haspopup="dialog"
    @click="emit('open', $event)"
  >
    <span class="operations-account__name">
      {{ displayName }}
    </span>
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
    >
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="9.5" r="2.75" />
      <path d="M6.5 19.75v-1a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v1" />
    </svg>
  </button>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ readonly name: string | null }>();
const emit = defineEmits<{ open: [event: MouseEvent] }>();
const displayName = computed(() => props.name ?? "Аккаунт");
</script>

<style scoped>
.operations-account {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 44px;
  max-width: 100%;
  min-height: 44px;
  padding: 0 11px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--color-foreground);
  cursor: pointer;
}
.operations-account:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.operations-account svg {
  flex-shrink: 0;
  color: var(--color-foreground-muted);
}
.operations-account__name {
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  line-height: 19.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 767px) {
  .operations-account__name {
    font-size: 12px;
    line-height: 16px;
  }
}
</style>
