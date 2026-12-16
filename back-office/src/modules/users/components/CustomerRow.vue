<template>
  <li class="customer-row">
    <span class="customer-row__avatar" aria-hidden="true">{{
      props.customer.initials
    }}</span>
    <div class="customer-row__identity">
      <span class="customer-row__name">{{ props.customer.name }}</span>
      <div class="customer-row__details">
        <span class="customer-row__phone">{{ props.customer.phone }}</span>
        <CustomerStatusBadge :blocked="props.customer.blocked" />
      </div>
    </div>
    <button
      class="customer-row__action"
      :class="{ 'customer-row__action--unlock': props.customer.blocked }"
      type="button"
      :aria-label="`Открыть карточку клиента: ${props.customer.name}, ${props.customer.phone}`"
      aria-haspopup="dialog"
      @click="requestBlock"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path v-if="props.customer.blocked" d="M9 10V7a3 3 0 0 1 5.8-1" />
        <path v-else d="M9 10V7a3 3 0 0 1 6 0v3" />
        <path d="M12 14v3" />
      </svg>
    </button>
  </li>
</template>

<script setup lang="ts">
import CustomerStatusBadge from "./CustomerStatusBadge.vue";
import type { CustomerRowEmits, CustomerRowProps } from "./CustomerRow.types";

const props = defineProps<CustomerRowProps>();
const emit = defineEmits<CustomerRowEmits>();

function requestBlock(event: globalThis.MouseEvent) {
  const trigger = event.currentTarget;

  if (trigger instanceof globalThis.HTMLButtonElement) {
    emit("block", props.customer.id, trigger);
  }
}
</script>

<style scoped>
/* Геометрия и нейтральный аватар взяты из Customers 40:1301/40:2419;
   шкал этих размеров и цвета разделителя в теме нет. */
.customer-row {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  min-height: 68px;
  padding: 10px 12px 10px 16px;
  border-bottom: 1px solid #f0f0f0;
}
.customer-row:last-child {
  border-bottom: 0;
}
.customer-row__avatar {
  display: flex;
  height: 36px;
  align-items: center;
  justify-content: center;
  border-radius: var(--operations-radius-pill);
  color: var(--color-foreground-muted);
  background: #f0f0f0;
  font:
    600 12px/16px Inter,
    sans-serif;
}
.customer-row__identity {
  min-width: 0;
}
.customer-row__details {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 2px;
}
.customer-row__name {
  color: var(--color-foreground);
  font:
    600 14px/20px Inter,
    sans-serif;
  overflow-wrap: anywhere;
}
.customer-row__phone {
  color: var(--color-foreground-muted);
  font:
    400 12px/16px Inter,
    sans-serif;
  overflow-wrap: anywhere;
}
.customer-row__action {
  display: grid;
  width: 44px;
  height: 44px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--color-danger);
  cursor: pointer;
}
.customer-row__action--unlock {
  color: var(--operations-confirmed-foreground);
}
.customer-row__action:hover {
  background: var(--color-background);
}
.customer-row__action:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
</style>
