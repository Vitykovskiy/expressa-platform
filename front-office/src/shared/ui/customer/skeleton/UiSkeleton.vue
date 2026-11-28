<template>
  <div class="ui-skeleton" aria-hidden="true" />
</template>

<style scoped>
.ui-skeleton {
  min-height: var(--customer-skeleton-height, 1em);
  border-radius: var(--customer-radius-sm);
  background: var(--customer-skeleton-color, var(--customer-surface-muted));
  animation: customer-skeleton-pulse 1.5s ease-in-out infinite alternate;
}

@keyframes customer-skeleton-pulse {
  from {
    opacity: 0.62;
  }

  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-skeleton {
    animation: none;
  }
}
</style>
