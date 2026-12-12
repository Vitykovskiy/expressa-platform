<template>
  <UsersContent
    ref="content"
    :tab="props.tab"
    :customers="props.customers"
    :employees="props.employees"
    :query="props.query"
    :filter="props.filter"
    :loading="props.loading"
    :read-failure="props.readFailure"
    :dialog-suspended="dialogSuspended"
    @update:tab="emit('update:tab', $event)"
    @update:query="emit('update:query', $event)"
    @update:filter="emit('update:filter', $event)"
    @create="openCreate"
    @role="openRole"
    @access="openAccess"
    @customer-block="openCustomerBlock"
    @retry="emit('retry')"
  />
  <AddUserDialog
    v-if="visibleDialog?.kind === 'create'"
    :draft="visibleDialog.draft"
    :form-state="props.formState"
    :can-submit="props.canSubmit"
    :errors="props.createErrors"
    @close="closeDialog"
    @submit="emit('submit')"
    @update-draft="emit('updateDraft', $event)"
  />
  <UserAccessDialog
    v-else-if="visibleDialog && visibleDialog.kind !== 'customer-block'"
    :key="`${visibleDialog.kind}:${visibleDialog.user.id}`"
    :kind="visibleDialog.kind"
    :user="visibleDialog.user"
    :selected-role="visibleDialog.selectedRole"
    :form-state="props.formState"
    :can-submit="props.canSubmit"
    @close="closeDialog"
    @submit="emit('submit')"
    @select-role="emit('selectRole', $event)"
  />
  <CustomerBlockDialog
    v-else-if="visibleDialog"
    :draft="visibleDialog"
    :form-state="props.formState"
    :can-submit="props.canSubmit"
    @close="closeDialog"
    @submit="emit('submit')"
    @update-reason="emit('updateReason', $event)"
  />
</template>

<script setup lang="ts">
import { computed, useTemplateRef, watch } from "vue";
import UsersContent from "./components/UsersContent.vue";
import AddUserDialog from "./components/AddUserDialog.vue";
import UserAccessDialog from "./components/UserAccessDialog.vue";
import CustomerBlockDialog from "./components/CustomerBlockDialog.vue";
import type { UsersContentHandle } from "./components/UsersContent.types";
import type { UsersPageProps, UsersPageEmits } from "./UsersPage.types";
import "../../shared/ui/operations/operations.tokens.css";

const props = defineProps<UsersPageProps>();
const emit = defineEmits<UsersPageEmits>();
const content = useTemplateRef<UsersContentHandle>("content");
let dialogTrigger: globalThis.HTMLButtonElement | null = null;

const dialogSuspended = computed(
  () =>
    props.dialog !== null &&
    props.readFailure !== null &&
    props.formState !== "pending",
);

const visibleDialog = computed(() =>
  dialogSuspended.value ? null : props.dialog,
);

watch(() => visibleDialog.value !== null, restoreDialogFocus, {
  flush: "post",
});

function openCreate(trigger: globalThis.HTMLButtonElement) {
  dialogTrigger = trigger;
  emit("openCreate");
}

function openRole(
  userId: string,
  trigger: globalThis.HTMLButtonElement | null,
) {
  dialogTrigger = trigger;
  emit("openRole", userId);
}

function openAccess(
  userId: string,
  trigger: globalThis.HTMLButtonElement | null,
) {
  dialogTrigger = trigger;
  emit("openAccess", userId);
}

function openCustomerBlock(
  customerId: string,
  trigger: globalThis.HTMLButtonElement,
) {
  dialogTrigger = trigger;
  emit("openCustomerBlock", customerId);
}

function closeDialog() {
  if (!dialogSuspended.value) {
    emit("closeDialog");
  }
}

function restoreDialogFocus(open: boolean) {
  if (open) {
    return;
  }

  if (!dialogSuspended.value) {
    const trigger = dialogTrigger;

    dialogTrigger = null;

    // Меню уже снято с DOM; возвращаемся к его настоящей кнопке в строке.
    if (trigger?.isConnected) {
      trigger.focus();

      if (trigger.ownerDocument.activeElement === trigger) {
        return;
      }
    }
  }

  // При восстановлении списка или исчезновении строки фокус остаётся в разделе.
  content.value?.focusDirectory();
}
</script>
