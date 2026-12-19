<template>
  <OperationsModal
    class="catalog-product-dialog"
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
      class="catalog-product-form"
      :aria-busy="props.pending"
      @submit.prevent="requestSave"
    >
      <OperationsInput
        v-if="showParentBeforeName"
        :label="parentLabel"
        type="select"
        :model-value="props.draft.categoryId"
        :options="categoryOptions"
        :disabled="parentSelectionDisabled"
        required
        @update:model-value="emitDraftField('categoryId', $event)"
      />
      <OperationsInput
        :label="nameLabel"
        :model-value="props.draft.name"
        :disabled="props.pending"
        :placeholder="namePlaceholder"
        required
        autocomplete="off"
        @update:model-value="emitDraftField('name', $event)"
      />
      <OperationsInput
        v-if="!props.isOption"
        label="Описание"
        type="textarea"
        :model-value="props.draft.description"
        :disabled="props.pending"
        @update:model-value="emitDraftField('description', $event)"
      />
      <CatalogProductImageField
        v-if="!props.isOption"
        :open="props.open"
        :image="props.draft.image"
        :pending="props.pending"
        :read-image="props.readImage"
        @update:image="emitDraftField('image', $event)"
        @update:checking="imageChecking = $event"
      />
      <OperationsInput
        v-if="!showParentBeforeName"
        :label="parentLabel"
        type="select"
        :model-value="props.draft.categoryId"
        :options="categoryOptions"
        :disabled="parentSelectionDisabled"
        required
        @update:model-value="emitDraftField('categoryId', $event)"
      />
      <OperationsToggle
        v-if="!props.isOption"
        label="Размеры"
        :model-value="props.draft.hasSizes"
        :disabled="props.pending"
        @update:model-value="emitDraftField('hasSizes', $event)"
      />
      <div
        v-if="showChoicePrices"
        class="catalog-product-form__sizes"
        role="group"
        aria-label="Цены по размерам"
      >
        <div
          v-for="(choice, index) in props.draft.choices"
          :key="choice.key"
          class="catalog-product-form__size-row"
          role="group"
          :aria-label="`Размер ${index + 1}`"
        >
          <OperationsInput
            label="Размер"
            :hide-label="index > 0"
            :model-value="choice.label"
            :disabled="props.pending"
            :invalid="isInvalidChoiceLabel(choice.label)"
            :described-by="
              isInvalidChoiceLabel(choice.label) ? sizeErrorId : undefined
            "
            placeholder="220 мл"
            required
            autocomplete="off"
            @update:model-value="updateChoice(choice.key, 'label', $event)"
          />
          <OperationsInput
            label="Цена, ₽"
            :hide-label="index > 0"
            inputmode="decimal"
            :model-value="choice.price"
            :disabled="props.pending"
            :invalid="isInvalidPrice(choice.price.trim())"
            :described-by="
              isInvalidPrice(choice.price.trim()) ? priceErrorId : undefined
            "
            required
            @update:model-value="updateChoice(choice.key, 'price', $event)"
          />
          <button
            class="catalog-product-form__remove-size"
            type="button"
            :aria-label="`Удалить размер ${choice.label || index + 1}`"
            :disabled="props.pending"
            @click="removeChoice(choice.key)"
          >
            <img :src="CATALOG_DELETE_ICON" alt="" />
          </button>
        </div>
        <p
          v-if="sizeError"
          :id="sizeErrorId"
          class="catalog-product-form__error"
          role="status"
        >
          {{ sizeError }}
        </p>
        <OperationsButton
          class="catalog-product-form__add-size"
          label="Добавить размер"
          kind="secondary"
          compact
          :disabled="props.pending"
          @click="addChoice"
        />
      </div>
      <OperationsInput
        v-else
        label="Цена, ₽"
        inputmode="decimal"
        :model-value="props.draft.price"
        :disabled="props.pending"
        :invalid="invalidPrice"
        :described-by="invalidPrice ? priceErrorId : undefined"
        placeholder="Введите цену"
        required
        @update:model-value="emitDraftField('price', $event)"
      />
      <p
        v-if="invalidPrice"
        :id="priceErrorId"
        class="catalog-product-form__error"
      >
        Укажите цену целым числом от 0 до 2147483647.
      </p>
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
import { computed, shallowRef, useId } from "vue";
import { MAX_CATALOG_CHOICE_LABEL_LENGTH } from "../catalog.constants";
import {
  createEmptyChoiceDraft,
  findDuplicateChoiceLabels,
  isChoiceLabelTooLong,
  normalizeCatalogChoiceLabel,
  parseCatalogMoney,
} from "../catalog-pricing";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import OperationsToggle from "../../../shared/ui/operations/OperationsToggle.vue";
import CatalogDialogHeader from "./CatalogDialogHeader.vue";
import CatalogProductImageField from "./CatalogProductImageField.vue";
import { CATALOG_DELETE_ICON } from "./CatalogEditor.constants";
import type { CatalogProductDraft } from "../catalog-editor.types";
import type {
  CatalogProductDialogEmits,
  CatalogProductDialogProps,
} from "./CatalogEditor.types";

const props = defineProps<CatalogProductDialogProps>();
const emit = defineEmits<CatalogProductDialogEmits>();
const formId = useId();
const imageChecking = shallowRef(false);

const isEditing = computed(() => props.mode === "edit");

const title = computed(() => {
  if (props.isOption) {
    return isEditing.value ? "Редактировать опцию" : "Новая опция";
  }

  return isEditing.value ? "Редактировать товар" : "Новый товар";
});

const deleteLabel = computed(() =>
  props.isOption ? "Удалить опцию" : "Удалить товар",
);

const nameLabel = computed(() =>
  props.isOption ? "Название опции" : "Название товара",
);

const namePlaceholder = computed(() =>
  props.isOption ? "Например: Обычное молоко" : "Например: Капучино, Латте",
);

const parentLabel = computed(() => {
  if (props.isOption) {
    return "Группа опций";
  }

  return isEditing.value ? "Категория" : "Категория / группа опций";
});

const showParentBeforeName = computed(
  () => !isEditing.value && !props.isOption,
);

const parentSelectionDisabled = computed(
  () => props.pending || (isEditing.value && props.isOption),
);

const showChoicePrices = computed(
  () => !props.isOption && props.draft.hasSizes,
);
const sizeErrorId = useId();
const duplicateChoiceLabels = computed(() =>
  findDuplicateChoiceLabels(props.draft.choices),
);
const sizeError = computed(() => {
  if (duplicateChoiceLabels.value.size > 0) {
    return "Введите разные названия размеров.";
  }

  const hasLongLabel = props.draft.choices.some((choice) =>
    isChoiceLabelTooLong(normalizeCatalogChoiceLabel(choice.label)),
  );

  return hasLongLabel
    ? `Название размера должно быть не длиннее ${MAX_CATALOG_CHOICE_LABEL_LENGTH} символов.`
    : null;
});

const priceErrorId = useId();
const invalidPrice = computed(() =>
  showChoicePrices.value
    ? props.draft.choices.some((choice) => isInvalidPrice(choice.price.trim()))
    : isInvalidPrice(props.draft.price),
);

const saveLabel = computed(() => {
  if (props.pending) {
    return "Сохранение…";
  }

  return isEditing.value ? "Сохранить" : "Добавить";
});

const saveDisabled = computed(
  () => props.pending || imageChecking.value || !props.canSave,
);

const categoryOptions = computed(() => [
  { value: "", label: "Выберите категорию или группу", disabled: true },
  ...props.categories.map((option) => ({
    ...option,
    label:
      props.isOption && option.value === props.draft.categoryId
        ? (option.selectedLabel ?? option.label)
        : option.label,
  })),
]);

function emitDraftField<Key extends keyof CatalogProductDraft>(
  key: Key,
  value: CatalogProductDraft[Key],
) {
  if (props.pending) {
    return;
  }

  emit("update:draft", { ...props.draft, [key]: value });
}

function isInvalidPrice(value: string) {
  return value !== "" && parseCatalogMoney(value) === null;
}

function isInvalidChoiceLabel(value: string) {
  const label = normalizeCatalogChoiceLabel(value);

  return (
    isChoiceLabelTooLong(label) ||
    duplicateChoiceLabels.value.has(label.toLowerCase())
  );
}

function updateChoice(
  choiceKey: string,
  field: "label" | "price",
  value: string,
) {
  const choices = props.draft.choices.map((choice) =>
    choice.key === choiceKey ? { ...choice, [field]: value } : choice,
  );

  emitDraftField("choices", choices);
}

function addChoice() {
  emitDraftField("choices", [...props.draft.choices, createEmptyChoiceDraft()]);
}

function removeChoice(choiceKey: string) {
  const choices = props.draft.choices.filter(
    (choice) => choice.key !== choiceKey,
  );

  emitDraftField("choices", choices);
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
/* Геометрия исходной формы и строк цен локальна; подходящих токенов нет. */
.catalog-product-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
}
/* Цель нажатия исходных действий и переключателя сохраняется в 44px. */
:global(.catalog-product-dialog .operations-button),
:global(.catalog-product-dialog .catalog-dialog-header__delete),
:global(.catalog-product-dialog .operations-toggle__control) {
  min-height: 44px;
  min-width: 44px;
}
/* Исходные размеры, интервалы и типографика ценовых строк не имеют токенов. */
.catalog-product-form__sizes {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.catalog-product-form__size-row {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr) auto;
  align-items: end;
  gap: 8px;
}
.catalog-product-form__add-size {
  align-self: flex-start;
}
.catalog-product-form__remove-size {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 8px;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.catalog-product-form__remove-size:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.catalog-product-form__remove-size:focus-visible {
  outline: 2px solid var(--color-primary);
  border-radius: var(--radius-control);
}
/* Типографика исходной ошибки локальна; цвет принадлежит теме. */
.catalog-product-form__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 13px;
  line-height: 19.5px;
}
</style>
