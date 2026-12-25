<template>
  <form
    class="account-name"
    :class="{ 'account-name--editing': editing }"
    @submit.prevent="save"
    @keydown.esc="onEscape"
  >
    <UserRound class="account-name__icon" aria-hidden="true" :size="22" />
    <template v-if="editing">
      <label class="account-name__value account-name__field">
        Имя
        <input
          ref="input"
          v-model="draft"
          type="text"
          autocomplete="name"
          enterkeyhint="done"
          autocapitalize="words"
          :readonly="busy"
          :aria-invalid="empty"
          :aria-describedby="message ? 'name-message' : undefined"
          @input="failed = false"
        />
      </label>
      <div class="account-name__actions">
        <UiIconBtn
          class="account-name__button"
          aria-label="Отменить изменение имени"
          title="Отменить"
          :disabled="busy"
          @click="finishEditing"
        >
          <Undo2 :size="20" :stroke-width="2.25" aria-hidden="true" />
        </UiIconBtn>
        <UiIconBtn
          class="account-name__button account-name__save"
          type="submit"
          aria-label="Сохранить имя"
          title="Сохранить"
          :disabled="!canSave"
          :loading="session.registrationPending"
        >
          <LoaderCircle
            v-if="session.registrationPending"
            class="spinner"
            :size="20"
            aria-hidden="true"
          />
          <Check v-else :size="21" :stroke-width="2.6" aria-hidden="true" />
        </UiIconBtn>
      </div>
      <span v-if="message" id="name-message" role="alert">{{ message }}</span>
    </template>
    <template v-else>
      <div class="account-name__value">
        Имя
        <strong>{{ name }}</strong>
      </div>
      <UiIconBtn
        ref="trigger"
        class="account-name__button"
        aria-label="Изменить имя"
        title="Изменить имя"
        :disabled="busy"
        @click="start"
      >
        <Pencil :size="18" aria-hidden="true" />
      </UiIconBtn>
    </template>
  </form>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { Check, LoaderCircle, Pencil, Undo2, UserRound } from "lucide-vue-next";
import { useUpdateBlocker } from "@/shared/useUpdateBlocker";
import { useSessionStore } from "@/entities/customer/model/session.store";
import { sessionMessages } from "@/entities/customer/model/session.store.constants";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";

const props = defineProps<{ disabled: boolean }>();
const session = useSessionStore();
const name = computed(() => session.currentProfile?.name ?? "");
const busy = computed(() => props.disabled || session.registrationPending);
const trigger = useTemplateRef("trigger");
const input = useTemplateRef<HTMLInputElement>("input");
const editing = ref(false);

useUpdateBlocker(() => editing.value);
const draft = ref("");
const failed = ref(false);
const empty = computed(() => !draft.value.trim());
const canSave = computed(
  () => !busy.value && !empty.value && draft.value.trim() !== name.value,
);
const message = computed(() => {
  if (empty.value) {
    return "Введите имя.";
  }

  return failed.value ? sessionMessages.completeRegistration : "";
});
let mounted = true;

watch(
  message,
  (text) => {
    if (text && editing.value) {
      input.value?.form?.scrollIntoView({ block: "nearest" });
    }
  },
  { flush: "post" },
);

onBeforeUnmount(() => {
  mounted = false;
});

function onEscape(event: KeyboardEvent) {
  if (editing.value) {
    event.stopPropagation();
    event.preventDefault();
    void finishEditing();
  }
}

async function start() {
  draft.value = name.value;
  failed.value = false;
  editing.value = true;
  await nextTick();
  input.value?.focus();
  input.value?.select();
}

async function finishEditing() {
  if (busy.value) {
    return;
  }

  editing.value = false;
  await nextTick();
  const button: unknown = trigger.value?.$el;

  if (button instanceof HTMLButtonElement) {
    button.focus();
  }
}

async function save() {
  if (!editing.value || !canSave.value) {
    return;
  }

  failed.value = false;

  try {
    const saved = await session.updateName(draft.value, () => mounted);

    if (mounted && saved) {
      await finishEditing();
    }
  } catch {
    if (mounted) {
      failed.value = true;
      input.value?.focus();
    }
  }
}
</script>

<style scoped>
.account-name {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--customer-space-3) var(--customer-space-7);
  font-size: var(--customer-font-size-body);
}
.account-name__icon {
  color: var(--customer-background);
}
.account-name__value {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--customer-space-3);
}
.account-name__value strong,
.account-name__value input {
  font: inherit;
  font-size: var(--customer-font-size-2xl);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
  overflow-wrap: anywhere;
}
.account-name__field {
  position: relative;
  cursor: text;
}
.account-name__field::after {
  position: absolute;
  inset: auto 0 calc(-1 * var(--customer-space-3));
  height: 2px;
  content: "";
  border-radius: var(--customer-radius-round);
  background: var(--customer-border-account);
}
.account-name__field:focus-within::after {
  background: var(--customer-background);
}
.account-name__field input {
  min-width: 0;
  width: 100%;
  padding: 0;
  appearance: none;
  background: transparent;
  border: 0;
  border-radius: 0;
  color-scheme: light;
  outline: none;
  color: inherit;
  caret-color: var(--customer-background);
}
.account-name__actions {
  display: flex;
  gap: var(--customer-space-4);
}
.account-name__button {
  width: 44px;
  height: 44px;
  color: var(--customer-background);
  background: var(--customer-surface-account-preference);
  border: none;
}
.account-name__button:hover:not(:disabled) {
  background: var(--customer-color-blue-500-10);
}
.account-name__save {
  color: var(--customer-text);
  background: var(--customer-background);
}
.account-name__save:hover:not(:disabled) {
  background: var(--customer-color-brand-raised);
}
.account-name__save:disabled {
  color: var(--customer-color-blue-700-45);
  background: var(--customer-surface-account-preference);
  opacity: 1;
}
.account-name [role="alert"] {
  grid-column: 2 / -1;
  padding-top: var(--customer-space-3);
  color: var(--customer-danger);
}
@media (max-width: 360px) {
  .account-name--editing {
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: var(--customer-space-5);
  }
  .account-name--editing .account-name__icon {
    display: none;
  }
  .account-name [role="alert"] {
    grid-column: 1 / -1;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .spinner {
    animation: spin 0.9s linear infinite;
  }
}
@keyframes spin {
  to {
    transform: rotate(1turn);
  }
}
</style>
