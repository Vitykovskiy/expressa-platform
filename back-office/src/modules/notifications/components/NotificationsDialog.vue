<template>
  <OperationsModal
    :open="notifications.open"
    title="Уведомления"
    bottom-sheet
    @close="notifications.close"
  >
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
  </OperationsModal>
</template>

<script setup lang="ts">
import { onMounted, onScopeDispose } from "vue";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import OperationsToggle from "../../../shared/ui/operations/OperationsToggle.vue";
import { useNotificationsStore } from "../notifications.store";

const notifications = useNotificationsStore();

function refreshOnFocus() {
  void notifications.refresh();
}

onMounted(() => globalThis.addEventListener("focus", refreshOnFocus));
onScopeDispose(() => globalThis.removeEventListener("focus", refreshOnFocus));
</script>
