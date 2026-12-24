<template>
  <OperationsModal
    class="catalog-dialog catalog-category-dialog"
    :width="props.draft.isOptionGroup ? 660 : 480"
    :open="props.open"
    :title="title"
    :persistent="props.pending"
    bottom-sheet
    @close="requestClose"
  >
    <template #header="{ titleId }">
      <CatalogDialogHeader
        :title="title"
        :title-id="titleId"
        :summary="props.summary"
        :editing="isEditing"
        :pending="props.pending"
        :delete-label="deleteLabel"
        @delete="requestDelete"
      />
    </template>
    <form
      :id="formId"
      class="catalog-category-form"
      :aria-busy="props.pending"
      @submit.prevent="requestSave"
    >
      <OperationsInput
        :label="nameLabel"
        :model-value="props.draft.name"
        :disabled="props.pending"
        :placeholder="namePlaceholder"
        required
        autocomplete="off"
        @update:model-value="emitDraftField('name', $event)"
      />
      <template v-if="props.draft.isOptionGroup">
        <div class="catalog-switches">
          <CatalogChoice
            kind="switch"
            label="Обязательный выбор"
            :model-value="props.draft.required"
            :disabled="props.pending"
            @update:model-value="emitDraftField('required', $event)"
          />
          <CatalogChoice
            kind="switch"
            label="Единственный выбор"
            :model-value="props.draft.singleSelection"
            :disabled="props.pending"
            @update:model-value="emitDraftField('singleSelection', $event)"
          />
        </div>
        <OptionTreeEditor
          :nodes="props.draft.nodes"
          :required="props.draft.required"
          :disabled="props.pending"
          @change="emitDraftField('nodes', $event)"
        />
      </template>
      <fieldset v-else class="catalog-category-form__association">
        <legend>Опции для всех товаров</legend>
        <p v-if="!props.options.length" class="hint">
          Здесь появятся созданные категории опций.
        </p>
        <CatalogOptionGroupSelect
          v-else
          :model-value="props.draft.optionGroupIds"
          :options="props.options"
          :disabled="props.pending"
          @update:model-value="emitDraftField('optionGroupIds', $event)"
        />
      </fieldset>
    </form>
    <template #actions>
      <OperationsButton
        label="Отмена"
        kind="ghost"
        compact
        :disabled="props.pending"
        @click="requestClose"
      />
      <OperationsButton
        :label="saveLabel"
        compact
        type="submit"
        :form="formId"
        :disabled="saveDisabled"
      />
    </template>
  </OperationsModal>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import CatalogChoice from "./CatalogChoice.vue";
import OptionTreeEditor from "./OptionTreeEditor.vue";
import CatalogDialogHeader from "./CatalogDialogHeader.vue";
import CatalogOptionGroupSelect from "./CatalogOptionGroupSelect.vue";
import type { CatalogCategoryDraft } from "../catalog-editor.types";
import type {
  CatalogCategoryDialogEmits,
  CatalogCategoryDialogProps,
} from "./CatalogEditor.types";

const props = defineProps<CatalogCategoryDialogProps>();
const emit = defineEmits<CatalogCategoryDialogEmits>();
const formId = useId();
const isEditing = computed(() => props.mode === "edit");

const deleteLabel = computed(() =>
  props.draft.isOptionGroup ? "Удалить категорию опций" : "Удалить категорию",
);

const title = computed(() => {
  if (props.draft.isOptionGroup) {
    return isEditing.value ? "Категория опций" : "Новая категория опций";
  }

  return isEditing.value ? "Категория товаров" : "Новая категория товаров";
});
const nameLabel = "Название категории";

const namePlaceholder = computed(() =>
  props.draft.isOptionGroup
    ? "Например: Сахар, Молоко, Сироп"
    : "Например: Кофе, Чай, Десерты",
);

const saveLabel = computed(() => {
  if (props.pending) {
    return "Сохранение…";
  }

  return isEditing.value ? "Сохранить" : "Добавить";
});

const saveDisabled = computed(() => props.pending || !props.canSave);

function emitDraftField<Key extends keyof CatalogCategoryDraft>(
  key: Key,
  value: CatalogCategoryDraft[Key],
) {
  if (props.pending) {
    return;
  }

  emit("update:draft", { ...props.draft, [key]: value });
}

function requestSave() {
  if (saveDisabled.value) {
    return;
  }

  emit("save");
}

function requestDelete() {
  if (!isEditing.value || props.pending) {
    return;
  }

  emit("delete");
}

function requestClose() {
  if (props.pending) {
    return;
  }

  emit("close");
}
</script>

<style scoped>
.hint {
  color: var(--color-foreground-muted);
  font-size: 14px;
}
.catalog-category-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
.catalog-category-form__association {
  min-width: 0;
  border: 0;
}
legend {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  margin-bottom: 10px;
}
</style>
