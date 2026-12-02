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
    @retry="emit('retry')"
  />
  <AddUserDialog
    v-if="createDraft && !dialogSuspended"
    :draft="createDraft"
    :form-state="props.formState"
    :can-submit="props.canSubmit"
    :errors="props.createErrors"
    @close="closeDialog"
    @submit="emit('submit')"
    @update-draft="emit('updateDraft', $event)"
  />
  <UserAccessDialog
    v-else-if="accessDialog && !dialogSuspended"
    :key="dialogKey"
    :kind="accessDialog.kind"
    :user="accessDialog.user"
    :selected-role="accessDialog.selectedRole"
    :form-state="props.formState"
    :can-submit="props.canSubmit"
    @close="closeDialog"
    @submit="emit('submit')"
    @select-role="emit('selectRole', $event)"
  />
</template>

<script setup lang="ts">
import { computed, useTemplateRef, watch } from "vue";
import UsersContent from "./components/UsersContent.vue";
import AddUserDialog from "./components/AddUserDialog.vue";
import UserAccessDialog from "./components/UserAccessDialog.vue";
import type { EmployeePresentation } from "./components/Users.types";
import type { UsersPageProps, UsersPageEmits } from "./UsersPage.types";
import "../../shared/ui/operations/operations.tokens.css";

const props = defineProps<UsersPageProps>();
const emit = defineEmits<UsersPageEmits>();
const content = useTemplateRef<InstanceType<typeof UsersContent>>("content");
let dialogTrigger: globalThis.HTMLButtonElement | null = null;

const dialogSuspended = computed(
  () =>
    props.dialog !== null &&
    props.readFailure !== null &&
    props.formState !== "pending",
);

watch(
  () => props.dialog !== null && !dialogSuspended.value,
  restoreDialogFocus,
  { flush: "post" },
);

const createDraft = computed(() => {
  const dialog = props.dialog;

  return dialog?.kind === "create" ? dialog.draft : null;
});

const accessDialog = computed(() => {
  const dialog = props.dialog;

  if (dialog === null || dialog.kind === "create") {
    return null;
  }

  return dialog;
});

const dialogKey = computed(() => {
  const dialog = accessDialog.value;

  if (dialog === null) {
    return "closed";
  }

  return `${dialog.kind}:${dialog.user.id}`;
});

function openCreate(trigger: globalThis.HTMLButtonElement) {
  dialogTrigger = trigger;
  emit("openCreate");
}

function openRole(
  user: EmployeePresentation,
  trigger: globalThis.HTMLButtonElement | null,
) {
  dialogTrigger = trigger;
  emit("openRole", user);
}

function openAccess(
  user: EmployeePresentation,
  trigger: globalThis.HTMLButtonElement | null,
) {
  dialogTrigger = trigger;
  emit("openAccess", user);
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
