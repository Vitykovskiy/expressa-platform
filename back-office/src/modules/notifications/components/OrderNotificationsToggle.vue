<template>
  <OperationsToggle
    label="Уведомления о заказах"
    :accessible-label="
      notifications.enabled ? 'Выключить уведомления' : 'Включить уведомления'
    "
    :model-value="notifications.enabled"
    :busy="notifications.busy"
    :disabled="notifications.busy"
    :divider="false"
    @update:model-value="notifications.setEnabled"
  />
</template>

<script setup lang="ts">
import { onMounted, onScopeDispose } from "vue";
import OperationsToggle from "../../../shared/ui/operations/OperationsToggle.vue";
import { useNotificationsStore } from "../notifications.store";

const notifications = useNotificationsStore();

function refreshOnFocus() {
  void notifications.refresh();
}

onMounted(() => globalThis.addEventListener("focus", refreshOnFocus));
onScopeDispose(() => globalThis.removeEventListener("focus", refreshOnFocus));
</script>
