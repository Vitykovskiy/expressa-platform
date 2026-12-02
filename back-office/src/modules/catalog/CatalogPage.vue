<template>
  <main ref="root" class="catalog-page" tabindex="-1">
    <CatalogMenu
      :categories="lists.categories"
      :option-groups="lists.optionGroups"
      :summary="summary"
      :loading="initialLoading"
      :read-failure="readFailure"
      :disabled="commandsDisabled"
      @create-category="editor.openCategory(null)"
      @create-product="editor.openProduct(null)"
      @edit-category="editor.openCategory($event)"
      @edit-option-group="editor.openCategory($event, true)"
      @edit-product="editor.openProduct($event)"
      @retry="catalog.load"
    />
    <template v-if="showEditor">
      <CatalogCategoryDialog
        v-if="categoryEditor"
        :open="ordinaryDialogOpen"
        :mode="editor.mode.value"
        :summary="categoryEditor.summary"
        :pending="editor.busy.value"
        :can-save="editor.canSave.value"
        :draft="categoryEditor.draft"
        :options="editor.categoryOptions.value"
        @update:draft="editor.updateCategory"
        @save="editor.submit"
        @delete="editor.requestDelete"
        @close="closeEditor"
      />
      <CatalogProductDialog
        v-if="productEditor"
        :open="ordinaryDialogOpen"
        :mode="editor.mode.value"
        :summary="productEditor.summary"
        :pending="editor.busy.value"
        :can-save="editor.canSave.value"
        :draft="productEditor.draft"
        :categories="editor.productOptions.value"
        :is-option="editor.productOption.value"
        @update:draft="editor.updateProduct"
        @save="editor.submit"
        @delete="editor.requestDelete"
        @close="closeEditor"
      />
      <OperationsModal
        v-if="editor.confirmation.value"
        :open="true"
        :title="editor.confirmation.value.title"
        :description="editor.confirmation.value.description"
        layout="confirmation"
        bottom-sheet
        @close="cancelConfirmation"
      >
        <template #actions>
          <OperationsButton
            label="Отмена"
            kind="ghost"
            compact
            @click="editor.cancelConfirmation"
          />
          <OperationsButton
            label="Подтвердить"
            :kind="confirmationKind"
            compact
            @click="editor.confirm"
          />
        </template>
      </OperationsModal>
    </template>
  </main>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onActivated,
  onDeactivated,
  shallowRef,
  onScopeDispose,
  useTemplateRef,
  watch,
} from "vue";
import { useCatalogStore } from "./catalog.store";
import { countLabel, mapCatalogLists } from "./catalog.mapper";
import { useCatalogEditor } from "./catalog-editor";
import CatalogCategoryDialog from "./components/CatalogCategoryDialog.vue";
import CatalogProductDialog from "./components/CatalogProductDialog.vue";
import CatalogMenu from "./components/CatalogMenu.vue";
import OperationsModal from "../../shared/ui/operations/OperationsModal.vue";
import OperationsButton from "../../shared/ui/operations/OperationsButton.vue";
import { useOperationsReadState } from "../../shared/ui/operations/useOperationsReadState";
import type { CatalogPageEmits, CatalogPageProps } from "./CatalogPage.types";

const props = defineProps<CatalogPageProps>();
const emit = defineEmits<CatalogPageEmits>();
const catalog = useCatalogStore();
const readFailure = useOperationsReadState(
  () => catalog.error !== null,
  () => catalog.readRevision,
);
const editor = useCatalogEditor();
const presentationActive = shallowRef(true);
const root = useTemplateRef<globalThis.HTMLElement>("root");
let disposed = false;

const showEditor = computed(
  () =>
    presentationActive.value &&
    (readFailure.value === null || editor.busy.value),
);

const lists = computed(() => {
  if (catalog.data === null || readFailure.value !== null) {
    // Пустая проекция до ответа не означает пустое меню: загрузка и ошибка передаются отдельно.
    return { categories: [], optionGroups: [] };
  }

  return mapCatalogLists(catalog.data);
});

const initialLoading = computed(
  () => catalog.loading || (catalog.data === null && catalog.error === null),
);

const commandsDisabled = computed(
  () =>
    readFailure.value !== null ||
    catalog.stale ||
    catalog.loading ||
    editor.busy.value ||
    catalog.data === null,
);

const summary = computed(() => {
  const categories = countLabel(lists.value.categories.length, [
    "категория",
    "категории",
    "категорий",
  ]);
  const optionGroups = countLabel(lists.value.optionGroups.length, [
    "группа опций",
    "группы опций",
    "групп опций",
  ]);

  return `${categories} и ${optionGroups}`;
});

const categoryEditor = computed(() =>
  editor.editor.value?.kind === "category" ? editor.editor.value : null,
);

const productEditor = computed(() =>
  editor.editor.value?.kind === "product" ? editor.editor.value : null,
);

const ordinaryDialogOpen = computed(() => editor.confirmation.value === null);

const confirmationKind = computed(() =>
  editor.confirmation.value?.destructive
    ? ("destructive" as const)
    : ("primary" as const),
);

function closeEditor() {
  if (showEditor.value) {
    editor.close();
  }
}

function cancelConfirmation() {
  if (showEditor.value) {
    editor.cancelConfirmation();
  }
}

onActivated(() => {
  presentationActive.value = true;
});

onDeactivated(() => {
  // Teleport снимается вместе с представлением, черновик остаётся в editor.
  presentationActive.value = false;
});

watch(
  showEditor,
  (visible) => {
    if (!visible && presentationActive.value && editor.editor.value !== null) {
      root.value?.focus();
    }
  },
  { flush: "post" },
);

watch(
  () => catalog.sessionExpired,
  (expired) => {
    if (expired) {
      editor.reset();
      emit("sessionExpired");
    }
  },
);

watch(
  () => props.context,
  (context) => {
    editor.reset();
    void catalog.activate(context);
  },
);

onMounted(async () => {
  globalThis.document.title = "Меню — Expressa";
  await nextTick();

  if (disposed) {
    return;
  }

  root.value?.focus();
  await catalog.activate(props.context);
});

onScopeDispose(() => {
  // KeepAlive сохраняет черновик; обычные чтения при смене раздела останавливает AppContent.
  disposed = true;
  catalog.deactivate();
});
</script>

<style scoped>
.catalog-page {
  flex: 1;
  min-width: 0;
  height: 100dvh;
  overflow: auto;
  outline: none;
  background: var(--color-surface);
}
@media (max-width: 767px) {
  .catalog-page {
    height: calc(100dvh - 60px);
    background: var(--color-background);
  }
}
</style>
