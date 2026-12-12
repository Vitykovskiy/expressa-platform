<template>
  <li class="customer-row">
    <span class="customer-row__avatar">{{ props.customer.initials }}</span>
    <div class="customer-row__identity">
      <span class="customer-row__name">{{ props.customer.name }}</span>
      <p class="customer-row__phone">{{ props.customer.phone }}</p>
      <span
        class="customer-row__status"
        :class="{ 'customer-row__status--blocked': props.customer.blocked }"
      >
        {{ props.customer.blocked ? "Заблокирован" : "Активен" }}
      </span>
    </div>
    <OperationsButton
      class="customer-row__action"
      :label="actionLabel"
      v-bind="{ 'aria-label': `${actionLabel}: ${props.customer.name}` }"
      kind="secondary"
      compact
      @click="requestBlock"
    />
  </li>
</template>

<script setup lang="ts">
import { computed } from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import type { CustomerRowEmits, CustomerRowProps } from "./CustomerRow.types";

const props = defineProps<CustomerRowProps>();
const emit = defineEmits<CustomerRowEmits>();
const actionLabel = computed(() =>
  props.customer.blocked ? "Разблокировать" : "Блокировать",
);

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
  padding: 14px 16px;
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
.customer-row__name {
  color: var(--color-foreground);
  font:
    600 14px/20px Inter,
    sans-serif;
  overflow-wrap: anywhere;
}
.customer-row__phone {
  margin: 2px 0 0;
  color: var(--color-foreground-muted);
  font:
    400 12px/16px Inter,
    sans-serif;
  overflow-wrap: anywhere;
}
.customer-row__status {
  display: inline-block;
  margin-top: 4px;
  color: var(--color-foreground-muted);
  font-size: 12px;
  line-height: 16px;
}
.customer-row__status--blocked {
  color: var(--color-danger);
}
@media (max-width: 767px) {
  .customer-row {
    grid-template-columns: 36px minmax(0, 1fr);
    row-gap: 8px;
  }
  .customer-row__action {
    grid-column: 2;
    justify-self: start;
  }
}
</style>
