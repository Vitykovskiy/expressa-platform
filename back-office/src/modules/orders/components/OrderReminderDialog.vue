<template>
  <OperationsModal
    :open="open"
    :title="title"
    :width="432"
    layout="confirmation"
    @close="reminders.dismiss"
  >
    <template #header="{ titleId }">
      <div class="reminder-heading">
        <span class="reminder-symbol" aria-hidden="true">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5M12 16h.01" />
          </svg>
        </span>
        <div>
          <h2 :id="titleId">{{ title }}</h2>
          <p v-if="single">{{ single.detail }}</p>
        </div>
      </div>
    </template>
    <div v-if="!single" class="reminder-list">
      <button
        v-for="item in entries"
        :key="item.id"
        class="reminder-entry"
        type="button"
        @click="openOrder(item.id)"
      >
        <span>
          <strong>Заказ № {{ item.number }}</strong>
          <span>{{ item.state }}</span>
        </span>
        <span class="reminder-elapsed">{{ item.wait }}</span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="m7 4 6 6-6 6" />
        </svg>
      </button>
    </div>
    <template #actions>
      <OperationsButton
        label="Закрыть"
        kind="secondary"
        @click="reminders.dismiss"
      />
      <OperationsButton
        :label="single ? 'Открыть заказ' : 'К заказам'"
        @click="openOrder(single?.id)"
      />
    </template>
  </OperationsModal>
</template>
<script setup lang="ts">
import { displayOrderNumber } from "../../../shared/order-number";
import { computed, ref, watch } from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import { useOrderRemindersStore } from "../order-reminders.store";
import type {
  ReminderDialogProps,
  ReminderDialogEmits,
} from "../order-reminders.types";

const props = defineProps<ReminderDialogProps>();
const emit = defineEmits<ReminderDialogEmits>();
const reminders = useOrderRemindersStore();
const open = ref(false);
const entries = computed(() =>
  reminders.critical.map((item) => {
    const number = displayOrderNumber(item.number);

    return {
      id: item.orderId,
      number,
      state:
        item.reason === "confirmation"
          ? "Не подтверждён"
          : "Проверить готовность",
      wait: `${item.waitMinutes}\u00a0мин`,
      title:
        item.reason === "confirmation"
          ? `Заказ № ${number} не подтверждён`
          : `Проверьте готовность заказа № ${number}`,
      detail: `С оформления ${item.waitMinutes}\u00a0мин`,
    };
  }),
);
const single = computed(() =>
  entries.value.length === 1 ? entries.value[0] : undefined,
);
const title = computed(() => single.value?.title ?? "Заказы требуют внимания");

watch(
  [() => props.context, () => props.online],
  ([context, online], _, onCleanup) => {
    if (online) {
      onCleanup(reminders.connect(context, () => emit("sessionExpired")));
    }
  },
  { immediate: true },
);

watch(
  [entries, () => props.blocked],
  ([items, blocked]) => {
    // Открытая форма завершается первой. Собственное окно тоже регистрируется как активное.
    open.value = items.length > 0 && (open.value || !blocked);
  },
  { immediate: true },
);

function openOrder(id?: string) {
  reminders.dismiss();
  emit("openOrder", id);
}
</script>
<style scoped>
.reminder-heading,
.reminder-entry {
  display: flex;
  gap: 14px;
  align-items: center;
}
.reminder-symbol {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: var(--color-danger);
  background: color-mix(in srgb, var(--color-danger) 9%, var(--color-surface));
}
.reminder-heading h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.35;
  text-wrap: balance;
}
.reminder-heading p,
.reminder-entry span span {
  display: block;
  margin: 4px 0 0;
  color: var(--color-foreground-muted);
  font-size: 14px;
  line-height: 20px;
}
.reminder-list {
  max-height: 45dvh;
  overflow: auto;
  border-block: 1px solid var(--color-border);
}
.reminder-entry {
  width: 100%;
  gap: 8px;
  padding: 12px 2px;
  text-align: left;
  font-size: 15px;
  line-height: 20px;
}
.reminder-elapsed {
  margin-left: auto;
  color: var(--color-foreground-muted);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.reminder-entry strong {
  font-weight: 600;
}
.reminder-entry svg {
  flex: none;
  color: var(--color-foreground-muted);
}
.reminder-entry + .reminder-entry {
  border-top: 1px solid var(--color-border);
}
@media (hover: hover) {
  .reminder-entry:hover {
    color: var(--color-primary);
  }
}
.reminder-entry:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
</style>
