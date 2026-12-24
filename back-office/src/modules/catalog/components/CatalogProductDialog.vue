<template>
  <OperationsModal
    class="catalog-dialog catalog-product-dialog"
    :width="576"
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
      <div class="catalog-product-form__identity">
        <CatalogSelect
          :label="parentLabel"
          placeholder="Выберите категорию"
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
      </div>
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
      <section class="pricing" aria-label="Цены товара">
        <div class="pricing__header">
          <strong>{{ showChoicePrices ? "Цены" : "Цена, ₽" }}</strong>
          <CatalogChoice
            v-if="!props.isOption"
            kind="switch"
            label="По размерам"
            :model-value="props.draft.hasSizes"
            :disabled="props.pending"
            @update:model-value="emitDraftField('hasSizes', $event)"
          />
        </div>
        <div
          v-if="showChoicePrices"
          class="catalog-product-form__sizes"
          role="group"
          aria-label="Цены по размерам"
        >
          <div
            v-for="(choice, index) in props.draft.choices"
            :id="formId + choice.key"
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
              inputmode="numeric"
              placeholder="250"
              :model-value="choice.price"
              :disabled="props.pending"
              :invalid="isInvalidPrice(choice.price.trim())"
              :described-by="
                isInvalidPrice(choice.price.trim())
                  ? priceErrorId + choice.key
                  : undefined
              "
              required
              @update:model-value="updateChoice(choice.key, 'price', $event)"
            />
            <button
              v-if="
                props.draft.choices.length > 1 || choice.label || choice.price
              "
              class="catalog-icon-button remove"
              title="Удалить размер"
              type="button"
              :aria-label="`Удалить размер ${choice.label || index + 1}`"
              :disabled="props.pending"
              @click="removeChoice(choice.key)"
            >
              <svg aria-hidden="true" viewBox="0 0 22 22">
                <path d="m5.5 5.5 11 11m0-11-11 11" />
              </svg>
            </button>
            <p
              v-if="isInvalidPrice(choice.price.trim())"
              :id="priceErrorId + choice.key"
              role="status"
              class="catalog-product-form__error"
            >
              {{ priceMessage(choice.price.trim()) }}
            </p>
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
            class="catalog-add catalog-product-form__add-size"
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
          hide-label
          inputmode="numeric"
          :model-value="props.draft.price"
          :disabled="props.pending"
          :invalid="invalidPrice"
          :described-by="invalidPrice ? priceErrorId : undefined"
          placeholder="Введите цену"
          required
          @update:model-value="emitDraftField('price', $event)"
        />
        <p
          v-if="!showChoicePrices && invalidPrice"
          :id="priceErrorId"
          role="status"
          class="catalog-product-form__error"
        >
          {{ priceMessage(props.draft.price) }}
        </p>
      </section>
      <ProductOptionRules
        v-if="!props.isOption && props.catalog && props.draft.categoryId"
        :key="props.draft.categoryId"
        :catalog="props.catalog"
        :category-id="props.draft.categoryId"
        :rules="props.draft.optionRules"
        :disabled="props.pending"
        @change="emitDraftField('optionRules', $event)"
      />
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
import { computed, nextTick, shallowRef, useId } from "vue";
import {
  MAX_CATALOG_CHOICE_LABEL_LENGTH,
  MAX_CATALOG_MONEY,
} from "../catalog.constants";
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
import CatalogChoice from "./CatalogChoice.vue";
import CatalogDialogHeader from "./CatalogDialogHeader.vue";
import ProductOptionRules from "./ProductOptionRules.vue";
import CatalogProductImageField from "./CatalogProductImageField.vue";
import CatalogSelect from "./CatalogSelect.vue";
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

  return "Категория товаров";
});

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
const invalidPrice = computed(() => isInvalidPrice(props.draft.price));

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

function priceMessage(value: string) {
  if (/^\d+$/.test(value)) {
    return `Максимальная цена — ${MAX_CATALOG_MONEY.toLocaleString("ru-RU")} ₽.`;
  }

  return value.startsWith("-")
    ? "Цена не может быть отрицательной."
    : "Введите цену в целых рублях, например 250.";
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

async function focusField(key: string) {
  await nextTick();
  globalThis.document
    .getElementById(formId + key)
    ?.querySelector("input")
    ?.focus();
}

function addChoice() {
  const choice = createEmptyChoiceDraft();

  emitDraftField("choices", [...props.draft.choices, choice]);
  void focusField(choice.key);
}

function removeChoice(choiceKey: string) {
  const choices = props.draft.choices.filter(
    (choice) => choice.key !== choiceKey,
  );

  if (!choices.length) {
    const empty = createEmptyChoiceDraft();

    emitDraftField("choices", [empty]);
    void focusField(empty.key);

    return;
  }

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
  gap: 16px;
  width: 100%;
}
.catalog-product-form__identity {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
@media (min-width: 551px) {
  .catalog-product-form__identity {
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  }
  /* У OperationsInput нет настройки числа строк. В верхней части
     карточки оставляем две строки и ручное растягивание поля. */
  .catalog-product-form :deep(.operations-field__input--textarea) {
    height: 62px;
  }
}
.pricing {
  border-radius: 14px;
  background: var(--color-background);
  padding: 4px 14px 14px;
  min-width: 0;
}
.pricing__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--control-size);
  gap: 8px;
}
.pricing__header strong {
  font-size: 15px;
  font-weight: 600;
}
.catalog-product-form__sizes {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--color-border);
}
.catalog-product-form__size-row {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr) var(--control-size);
  align-items: end;
  column-gap: 8px;
  margin-right: -8px;
}
.catalog-product-form__sizes .catalog-product-form__add-size {
  width: 100%;
  margin-top: 4px;
  background: var(--color-surface);
}
.catalog-product-form__size-row .catalog-product-form__error {
  grid-column: 1 / -1;
  margin-right: 8px;
}
.pricing .catalog-product-form__error {
  margin-top: 6px;
}
/* Типографика исходной ошибки локальна; цвет принадлежит теме. */
.catalog-product-form__error {
  margin: 0;
  color: color-mix(in srgb, var(--color-danger) 78%, var(--color-foreground));
  font-size: 13px;
  line-height: 19.5px;
}
</style>
