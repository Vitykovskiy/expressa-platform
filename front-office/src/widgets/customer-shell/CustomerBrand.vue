<template>
  <span
    class="customer-brand"
    :class="{ 'customer-brand--prefixed': hasEnvironmentPrefix }"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path
        d="M4.6 10.1h13.3v3.4a6.65 6.65 0 0 1-13.3 0zM17.9 11.1h1.7a2.45 2.45 0 0 1 0 4.9h-2.45M7.4 7.1c-1.6-1.9 1.3-2.8.2-4.65m4.2 4.6c-1.6-1.9 1.3-2.8.2-4.65m4.1 4.65c-1.6-1.9 1.3-2.8.2-4.65"
      />
    </svg>
    <span>{{ appName }}</span>
  </span>
</template>

<script setup lang="ts">
const appName = import.meta.env.APP_NAME;
const hasEnvironmentPrefix = import.meta.env.APP_NAME_PREFIXED;
</script>

<style scoped>
.customer-brand {
  display: inline-flex;
  width: 9.0625rem; /* Контур 145 × 40 px в Figma. */
  max-width: 100%;
  min-height: var(--customer-space-17);
  align-items: center;
  justify-content: center;
  gap: var(--customer-space-5);
  padding-inline: var(--customer-space-5);
  color: var(--customer-text);
  border: 1px solid currentColor;
  border-radius: var(--customer-radius-md);
  font-family: var(--customer-font-family-heading);
  font-size: var(--customer-font-size-xl);
  font-weight: var(--customer-font-weight-bold);
  white-space: nowrap;
}
.customer-brand svg {
  flex: none;
  width: var(--customer-space-12);
  height: var(--customer-space-12);
}

.customer-brand--prefixed {
  width: max-content;
}

@media (max-width: 389px) {
  .customer-brand--prefixed {
    gap: var(--customer-space-3);
    padding-inline: var(--customer-space-4);
    font-size: var(--customer-font-size-body);
  }

  .customer-brand--prefixed svg {
    width: var(--customer-space-10);
    height: var(--customer-space-10);
  }
}
</style>
