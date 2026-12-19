<template>
  <div
    class="catalog-product-image"
    role="group"
    :aria-labelledby="photoLabelId"
  >
    <p :id="photoLabelId" class="catalog-product-image__label">
      Фото товара <span>Необязательно</span>
    </p>
    <input
      ref="photoInput"
      type="file"
      hidden
      accept="image/jpeg,image/png,image/webp"
      :disabled="disabled"
      @change="selectPhoto"
    />
    <div
      class="photo-field"
      :class="fieldClasses"
      :aria-busy="busy"
      @dragover.prevent="dragOver"
      @dragleave.self="dragging = false"
      @drop.prevent="dropPhoto"
    >
      <button
        v-if="!props.image"
        ref="chooseButton"
        type="button"
        class="photo-field__upload"
        :disabled="disabled"
        aria-label="Загрузить фото"
        :aria-describedby="hintId"
        @click="photoInput?.click()"
      >
        <span class="photo-field__placeholder">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M16 5h6M19 2v6"
            />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m3 17 5-5 4 4 4-5 5 6" />
          </svg>
        </span>
        <span class="photo-field__details">
          <span class="photo-field__title">{{ uploadLabel }}</span>
          <span :id="hintId" class="photo-field__hint">
            JPEG, PNG или WebP до 8&nbsp;МБ<br />
            До 40&nbsp;Мп · Рекомендуем 3:2
          </span>
        </span>
      </button>
      <template v-else>
        <div class="photo-field__preview">
          <img
            v-if="preview && !previewFailed"
            :key="preview.url"
            :src="preview.url"
            alt="Предпросмотр фото товара"
            @load="readDimensions"
            @error="previewFailed = true"
          />
          <button
            v-else-if="previewFailed"
            type="button"
            class="photo-field__retry"
            aria-label="Повторить загрузку фото"
            :disabled="disabled"
            @click="previewAttempt++"
          >
            Повторить
          </button>
        </div>
        <div class="photo-field__details" role="status">
          <span v-if="imageChecking">Проверка…</span>
          <span v-else-if="previewLoading">Загрузка…</span>
          <span v-else-if="previewFailed">Нет превью</span>
          <template v-else-if="preview">
            <span class="photo-field__title">{{ dimensions }}</span>
            <span class="photo-field__hint">{{ preview.summary }}</span>
          </template>
        </div>
        <div class="photo-field__actions">
          <button
            ref="chooseButton"
            type="button"
            class="photo-field__action"
            title="Заменить фото"
            aria-label="Заменить фото"
            :disabled="disabled"
            @click="photoInput?.click()"
          >
            <img :src="CATALOG_ASSETS.edit" alt="" />
          </button>
          <button
            type="button"
            class="photo-field__action photo-field__action--remove"
            title="Удалить фото"
            aria-label="Удалить фото"
            :disabled="disabled"
            @click="removePhoto"
          >
            <img :src="CATALOG_DELETE_ICON" alt="" />
          </button>
        </div>
      </template>
    </div>
    <p v-if="imageError" class="catalog-product-image__error" role="alert">
      {{ imageError }}
    </p>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onScopeDispose,
  ref,
  shallowRef,
  useId,
  watch,
} from "vue";
import { CATALOG_DELETE_ICON } from "./CatalogEditor.constants";
import { CATALOG_ASSETS } from "./CatalogMenu.constants";
import type {
  CatalogProductImageFieldProps,
  CatalogProductImageFieldEmits,
} from "./CatalogProductImageField.types";

const props = defineProps<CatalogProductImageFieldProps>();
const emit = defineEmits<CatalogProductImageFieldEmits>();
const photoLabelId = useId();
const photoInput = ref<HTMLInputElement | null>(null);
const hintId = useId();
const chooseButton = ref<HTMLButtonElement | null>(null);
const preview = shallowRef<{ url: string; summary: string } | null>(null);
const dimensions = shallowRef("");
const dragging = shallowRef(false);
const previewLoading = shallowRef(false);
const previewFailed = shallowRef(false);
const previewAttempt = shallowRef(0);
const imageError = shallowRef<string | null>(null);
const imageChecking = shallowRef(false);
let selectionVersion = 0;

const disabled = computed(() => props.pending || imageChecking.value);
const busy = computed(() => imageChecking.value || previewLoading.value);
const fieldClasses = computed(() => ({
  "photo-field--empty": props.image === null,
  "photo-field--dragging": dragging.value,
}));
const uploadLabel = computed(() => {
  if (dragging.value) {
    return "Отпустите файл";
  }

  return imageChecking.value ? "Проверка…" : "Загрузить фото";
});

function readDimensions(event: Event) {
  const image = event.target;

  if (image instanceof HTMLImageElement && image.src === preview.value?.url) {
    dimensions.value = `${image.naturalWidth} × ${image.naturalHeight}`;
  }
}

function describeImage(blob: Blob): string {
  const format =
    blob.type === "image/webp" ? "WebP" : blob.type.slice(6).toUpperCase();
  const kilobytes = blob.size / 1024;
  const size =
    kilobytes < 1024
      ? `${Math.max(1, Math.round(kilobytes))}\u00a0КБ`
      : `${(kilobytes / 1024).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}\u00a0МБ`;

  return `${format} · ${size}`;
}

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

    preview.value = null;
    dimensions.value = "";
    previewFailed.value = false;
    previewLoading.value = false;
    dragging.value = false;

    onCleanup(() => {
      controller.abort();

      if (preview.value) {
        URL.revokeObjectURL(preview.value.url);
      }
    });

    if (!visible || image === null) {
      return;
    }

    previewLoading.value = typeof image === "string";

    const blob =
      image instanceof File
        ? image
        : await props.readImage(image, controller.signal);

    if (controller.signal.aborted) {
      return;
    }

    previewLoading.value = false;
    previewFailed.value = blob === null;

    if (blob !== null) {
      preview.value = {
        url: URL.createObjectURL(blob),
        summary: describeImage(blob),
      };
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

function selectPhoto(event: Event) {
  const input = event.target;

  if (input instanceof HTMLInputElement) {
    const file = input.files?.[0];

    input.value = "";
    void checkPhoto(file);
  }
}

function dragOver(event: DragEvent) {
  dragging.value =
    !disabled.value && !!event.dataTransfer?.types.includes("Files");
}

function dropPhoto(event: DragEvent) {
  dragging.value = false;

  const files = event.dataTransfer?.files;

  if (!files?.length || disabled.value) {
    return;
  }

  if (files.length > 1) {
    imageError.value = "Выберите одно фото.";

    return;
  }

  void checkPhoto(files[0]);
}

async function checkPhoto(file: File | undefined) {
  if (!file || disabled.value || !props.open) {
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
      await nextTick();
      chooseButton.value?.focus({ preventScroll: true });
    }
  }
}

async function removePhoto() {
  cancelPhotoSelection();
  emit("update:image", null);
  await nextTick();
  chooseButton.value?.focus({ preventScroll: true });
}
</script>

<style scoped>
/* Размеры превью и интервалы локальны для формы. Область нажатия — 44 × 44 px, как у удаления размера. */
.catalog-product-image {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.catalog-product-image__label {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-foreground);
}
.catalog-product-image__label span,
.photo-field__hint {
  color: var(--color-foreground-muted);
  font-weight: 400;
}
.photo-field {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-surface);
}
.photo-field--empty {
  padding: 0;
  border-style: dashed;
  border-color: color-mix(
    in srgb,
    var(--color-primary) 22%,
    var(--color-border)
  );
  background: color-mix(in srgb, var(--color-primary) 2%, var(--color-surface));
}
.photo-field button {
  border: 0;
  border-radius: var(--radius-control);
  cursor: pointer;
}
.photo-field button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.photo-field button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.photo-field__upload {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 14px;
  padding: 16px;
  text-align: left;
  color: var(--color-primary);
  background: transparent;
}
.photo-field__placeholder {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-control);
  background: var(--operations-created-surface);
}
.photo-field__details {
  flex: 1;
  display: grid;
  min-width: 0;
  gap: 3px;
  font-size: 13px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.photo-field__title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
}
.photo-field__hint {
  font-size: 12px;
}
.photo-field__preview {
  flex: none;
  width: min(30%, 132px);
  aspect-ratio: 3 / 2;
  overflow: hidden;
  border-radius: calc(var(--radius-control) - 2px);
  background: var(--color-background);
}
.photo-field__preview img,
.photo-field__retry {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  object-fit: cover;
}
.photo-field__retry {
  color: var(--color-primary);
  background: transparent;
  font-size: 12px;
}
.photo-field__actions {
  display: flex;
  gap: 4px;
}
.photo-field__action {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  background: transparent;
}
.photo-field__action img {
  width: 20px;
  height: 20px;
}
.photo-field--dragging {
  border-color: var(--color-primary);
  background: var(--operations-created-surface);
}
.photo-field--dragging > * {
  pointer-events: none;
}
@media (hover: hover) {
  .photo-field__upload:hover:enabled {
    background: color-mix(in srgb, var(--color-primary) 4%, transparent);
  }
  .photo-field__action:hover:enabled {
    background: var(--operations-created-surface);
  }
  .photo-field__action--remove:hover:enabled {
    background: var(--operations-danger-surface);
  }
}
@media (max-width: 359px) {
  .photo-field:not(.photo-field--empty) {
    gap: 6px;
    padding: 8px;
  }
  .photo-field__preview {
    width: 28%;
  }
  .photo-field__upload {
    padding: 12px;
    gap: 10px;
  }
  .photo-field__actions {
    gap: 0;
  }
  .photo-field__title {
    font-size: 13px;
  }
  .photo-field__details {
    font-size: 12px;
  }
}
.catalog-product-image__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 13px;
  line-height: 19.5px;
}
</style>
