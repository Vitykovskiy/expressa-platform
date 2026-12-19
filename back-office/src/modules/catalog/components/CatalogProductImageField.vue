<template>
  <div class="catalog-product-image">
    <p :id="photoLabelId" class="catalog-product-image__label">
      Фото товара <span>· Необязательно</span>
    </p>
    <div
      class="catalog-product-image__body"
      :aria-labelledby="photoLabelId"
      role="group"
    >
      <div class="catalog-product-image__preview">
        <img
          v-if="previewUrl"
          :src="previewUrl"
          alt="Предпросмотр фото товара"
        />
        <span v-else-if="previewLoading">Загрузка…</span>
        <span v-else-if="previewFailed">Нет превью</span>
        <svg
          v-else
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8" cy="8" r="1.5" />
          <path d="m3 17 5-5 4 4 4-5 5 6" />
        </svg>
      </div>
      <div class="catalog-product-image__content">
        <p class="catalog-product-image__hint">
          JPEG, PNG или WebP до 8 МБ и 40 Мп. Лучше всего подойдёт
          горизонтальное фото 3:2.
        </p>
        <input
          ref="photoInput"
          type="file"
          hidden
          accept="image/jpeg,image/png,image/webp"
          :disabled="props.pending || imageChecking"
          @change="selectPhoto"
        />
        <div class="catalog-product-image__actions">
          <OperationsButton
            :label="selectLabel"
            kind="secondary"
            compact
            :disabled="props.pending || imageChecking"
            @click="photoInput?.click()"
          />
          <OperationsButton
            v-if="props.image !== null"
            label="Удалить"
            accessible-label="Удалить фото"
            kind="ghost"
            compact
            :disabled="props.pending || imageChecking"
            @click="removePhoto"
          />
          <OperationsButton
            v-if="previewFailed && typeof props.image === 'string'"
            label="Повторить"
            kind="ghost"
            compact
            :disabled="props.pending || imageChecking"
            @click="previewAttempt++"
          />
        </div>
      </div>
    </div>
    <p v-if="imageError" class="catalog-product-image__error" role="alert">
      {{ imageError }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, useId, watch } from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import type {
  CatalogProductImageFieldProps,
  CatalogProductImageFieldEmits,
} from "./CatalogProductImageField.types";

const props = defineProps<CatalogProductImageFieldProps>();
const emit = defineEmits<CatalogProductImageFieldEmits>();
const photoLabelId = useId();
const photoInput = ref<HTMLInputElement | null>(null);
const previewUrl = shallowRef<string | null>(null);
const previewLoading = shallowRef(false);
const previewFailed = shallowRef(false);
const previewAttempt = shallowRef(0);
const imageError = shallowRef<string | null>(null);
const imageChecking = shallowRef(false);
let selectionVersion = 0;

const selectLabel = computed(() => {
  if (imageChecking.value) {
    return "Проверка…";
  }

  return props.image === null ? "Загрузить фото" : "Заменить";
});

function setChecking(checking: boolean) {
  imageChecking.value = checking;
  emit("update:checking", checking);
}

function cancelPhotoSelection() {
  selectionVersion += 1;
  setChecking(false);
  imageError.value = null;
}

onScopeDispose(cancelPhotoSelection);

watch(
  [() => props.image, () => props.open, previewAttempt],
  async ([image, visible], _, onCleanup) => {
    const controller = new AbortController();

    previewUrl.value = null;
    previewFailed.value = false;
    previewLoading.value = false;
    onCleanup(() => {
      controller.abort();

      if (previewUrl.value !== null) {
        URL.revokeObjectURL(previewUrl.value);
      }
    });

    if (!visible || image === null) {
      return;
    }

    if (image instanceof File) {
      previewUrl.value = URL.createObjectURL(image);

      return;
    }

    previewLoading.value = true;
    const blob = await props.readImage(image, controller.signal);

    if (controller.signal.aborted) {
      return;
    }

    previewLoading.value = false;
    previewFailed.value = blob === null;

    if (blob !== null) {
      previewUrl.value = URL.createObjectURL(blob);
    }
  },
  { immediate: true, flush: "sync" },
);

watch(
  () => props.open,
  (visible) => {
    if (!visible) {
      cancelPhotoSelection();
    }
  },
  { flush: "sync" },
);

async function selectPhoto(event: Event) {
  const input = event.target;

  if (!(input instanceof HTMLInputElement)) {
    return;
  }

  const file = input.files?.[0];

  input.value = "";

  if (
    file === undefined ||
    props.pending ||
    imageChecking.value ||
    !props.open
  ) {
    return;
  }

  imageError.value = null;

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    imageError.value = "Выберите изображение JPEG, PNG или WebP.";

    return;
  }

  if (file.size > 8 * 1024 * 1024) {
    imageError.value = "Размер файла не должен превышать 8 МБ.";

    return;
  }

  const version = ++selectionVersion;

  setChecking(true);

  try {
    const bitmap = await globalThis.createImageBitmap(file);
    const pixels = bitmap.width * bitmap.height;

    bitmap.close();

    if (version !== selectionVersion || !props.open || props.pending) {
      return;
    }

    if (pixels > 40_000_000) {
      imageError.value = "Разрешение изображения не должно превышать 40 Мп.";

      return;
    }

    emit("update:image", file);
  } catch {
    if (version === selectionVersion) {
      imageError.value =
        "Не удалось открыть изображение. Выберите другой файл.";
    }
  } finally {
    if (version === selectionVersion) {
      setChecking(false);
    }
  }
}

function removePhoto() {
  cancelPhotoSelection();
  emit("update:image", null);
}
</script>

<style scoped>
.catalog-product-image {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.catalog-product-image__label {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-foreground);
}
.catalog-product-image__label span,
.catalog-product-image__hint {
  color: var(--color-foreground-muted);
  font-weight: 400;
}
.catalog-product-image__body {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}
.catalog-product-image__preview {
  display: grid;
  place-items: center;
  flex: none;
  width: clamp(72px, 23vw, 104px);
  aspect-ratio: 3 / 2;
  overflow: hidden;
  border-radius: var(--radius-control);
  color: var(--color-foreground-muted);
  background: var(--color-background);
  font-size: 11px;
  text-align: center;
}
.catalog-product-image__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.catalog-product-image__content {
  min-width: 0;
  display: grid;
  gap: 8px;
}
.catalog-product-image__hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
}
.catalog-product-image__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.catalog-product-image__actions .operations-button {
  padding-inline: 10px;
}
@media (max-width: 359px) {
  .catalog-product-image__body {
    align-items: flex-start;
  }
}
.catalog-product-image__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 13px;
  line-height: 19.5px;
}
</style>
