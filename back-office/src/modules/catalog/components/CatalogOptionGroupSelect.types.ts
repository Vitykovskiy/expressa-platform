import type { CatalogSelectOption } from "./CatalogSelect.types";

export interface CatalogOptionGroupSelectProps {
  readonly modelValue: readonly string[];
  readonly options: readonly CatalogSelectOption[];
  readonly disabled: boolean;
}

export interface CatalogOptionGroupSelectEmits {
  /** Порядок выбранных ID сохраняется; черновиком владеет редактор. */
  "update:modelValue": [groupIds: readonly string[]];
}
