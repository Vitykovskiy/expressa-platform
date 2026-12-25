<template>
  <main ref="root" class="catalog-page" tabindex="-1">
    <CatalogMenu
      :categories="lists.categories"
      :option-groups="lists.optionGroups"
      :loading="initialLoading"
      :read-failure="readFailure"
      :disabled="commandsDisabled"
      @create-category="editor.openCategory(null)"
      @create-group="editor.openCategory(null, true)"
      @create-product="editor.openProduct(null, $event)"
      @edit-category="editor.openCategory($event)"
      @edit-option-group="editor.openCategory($event, true)"
      @edit-product="editor.openProduct($event)"
      @reorder="reorder"
      @scroll-top="root?.scrollTo(0, 0)"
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
        :pending="editor.busy.value"
        :can-save="editor.canSave.value"
        :draft="productEditor.draft"
        :catalog="catalog.data"
        :categories="editor.productCategories.value"
        :read-image="readImage"
        @update:draft="editor.updateProduct"
        @save="editor.submit"
        @delete="editor.requestDelete"
        @close="closeEditor"
      />
      <OperationsModal
        v-if="editor.confirmation.value"
        class="catalog-dialog"
        :open="true"
        :title="editor.confirmation.value.title"
        :description="editor.confirmation.value.description"
        layout="confirmation"
        bottom-sheet
        @close="cancelConfirmation"
      >
        <template #actions>
          <OperationsButton
            :label="discarding ? 'Продолжить' : 'Отмена'"
            kind="ghost"
            compact
            @click="editor.cancelConfirmation"
          />
          <OperationsButton
            :label="confirmationLabel"
            kind="destructive"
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
import { readCatalogImage } from "./catalog.api";
import { useCatalogStore } from "./catalog.store";
import { mapCatalogLists } from "./catalog.mapper";
import { useUpdateBlocker } from "../../shared/useUpdateBlocker";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { useCatalogEditor } from "./catalog-editor";
import CatalogCategoryDialog from "./components/CatalogCategoryDialog.vue";
import CatalogProductDialog from "./components/CatalogProductDialog.vue";
import CatalogMenu from "./components/CatalogMenu.vue";
import OperationsModal from "../../shared/ui/operations/OperationsModal.vue";
import OperationsButton from "../../shared/ui/operations/OperationsButton.vue";
import { useOperationsReadState } from "../../shared/ui/operations/useOperationsReadState";
import type { CatalogPageProps } from "./CatalogPage.types";

const props = defineProps<CatalogPageProps>();
const catalog = useCatalogStore();
const readFailure = useOperationsReadState(
  () => catalog.error !== null,
  () => catalog.readRevision,
);
const editor = useCatalogEditor();
const notice = useOperationNoticeStore();

useUpdateBlocker(
  () =>
    catalog.saving ||
    editor.editor.value !== null ||
    editor.confirmation.value !== null,
);
const presentationActive = shallowRef(true);
const root = useTemplateRef<globalThis.HTMLElement>("root");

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
  () => catalog.data === null && (catalog.loading || catalog.error === null),
);

const commandsDisabled = computed(
  () =>
    readFailure.value !== null ||
    catalog.stale ||
    catalog.loading ||
    editor.busy.value ||
    catalog.data === null,
);

const categoryEditor = computed(() =>
  editor.editor.value?.kind === "category" ? editor.editor.value : null,
);

const productEditor = computed(() =>
  editor.editor.value?.kind === "product" ? editor.editor.value : null,
);

const discarding = computed(
  () => editor.confirmation.value?.command === "discard",
);
const ordinaryDialogOpen = computed(
  () => editor.confirmation.value === null || discarding.value,
);
const confirmationLabel = computed(() => {
  const command = editor.confirmation.value?.command;

  if (command === "discard") {
    return "Не сохранять";
  }

  if (command?.action === "archive") {
    return "Удалить";
  }

  return "Сохранить";
});

async function reorder(categoryIds: readonly string[]) {
  if (commandsDisabled.value || editor.editor.value) {
    return;
  }

  notice.clear("catalog");
  const result = await catalog.execute({
    action: "reorder-categories",
    categoryIds,
  });

  if (!presentationActive.value) {
    return;
  }

  if (result.kind === "rejected") {
    notice.show("error", result.message, "catalog");
  } else if (result.kind === "failed") {
    notice.show(
      "error",
      "Не удалось подтвердить новый порядок категорий.",
      "catalog",
    );
  }
}

function readImage(imageId: string, signal: AbortSignal) {
  return readCatalogImage(props.context.accessToken, imageId, signal);
}

function closeEditor() {
  if (showEditor.value) {
    editor.requestClose();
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
  [() => props.context.identityId, () => props.context.accessToken],
  editor.reset,
  { flush: "sync" },
);

onMounted(async () => {
  await nextTick();

  const page = root.value;

  if (presentationActive.value && page?.isConnected) {
    page.focus();
  }
});

// KeepAlive сохраняет черновик; обычные чтения при смене раздела останавливает AppContent.
// При уничтожении страницы поздний исход команды больше не относится к этому редактору.
onScopeDispose(editor.reset);
</script>

<style src="./catalog-controls.css"></style>

<style scoped>
.catalog-page {
  min-width: 0;
  height: 100%;
  overflow-y: auto;
  scroll-padding-top: 88px;
  outline: none;
  background: var(--color-surface);
}
@media (max-width: 767px) {
  .catalog-page {
    scroll-padding-top: 124px;
    background: var(--color-background);
  }
}
</style>
