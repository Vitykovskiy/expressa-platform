import {
  MAX_CATALOG_CHOICE_LABEL_LENGTH,
  MAX_CATALOG_MONEY,
} from "./catalog.constants";
import type { CatalogChoice } from "./catalog.types";
import type { CatalogChoiceDraft } from "./components/CatalogEditor.types";
import type { CatalogPricedChoice } from "./catalog-pricing.types";

export function parseCatalogMoney(value: string): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }

  const amount = Number(value);

  return Number.isSafeInteger(amount) && amount <= MAX_CATALOG_MONEY
    ? amount
    : null;
}

/** Неполная или недопустимая строка блокирует сохранение всего набора. */
export function readPricedChoices(
  drafts: readonly CatalogChoiceDraft[],
): readonly CatalogPricedChoice[] | null {
  if (drafts.length === 0 || findDuplicateChoiceLabels(drafts).size > 0) {
    return null;
  }

  const choices: CatalogPricedChoice[] = [];

  for (const draft of drafts) {
    const label = normalizeCatalogChoiceLabel(draft.label);
    const amount = parseCatalogMoney(draft.price.trim());

    if (label === "" || isChoiceLabelTooLong(label) || amount === null) {
      return null;
    }

    choices.push({ id: draft.id, label, amount });
  }

  return choices;
}

export function normalizeCatalogChoiceLabel(label: string): string {
  return label.trim().replace(/\s+/g, " ");
}

export function isChoiceLabelTooLong(label: string): boolean {
  return Array.from(label).length > MAX_CATALOG_CHOICE_LABEL_LENGTH;
}

export function findDuplicateChoiceLabels(
  drafts: readonly CatalogChoiceDraft[],
): ReadonlySet<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const draft of drafts) {
    const label = normalizeCatalogChoiceLabel(draft.label).toLowerCase();

    if (label === "") {
      continue;
    }

    if (seen.has(label)) {
      duplicates.add(label);
    }

    seen.add(label);
  }

  return duplicates;
}

export function createChoiceDrafts(
  choices: readonly CatalogChoice[],
): readonly CatalogChoiceDraft[] {
  if (choices.length === 0) {
    return [createEmptyChoiceDraft()];
  }

  // Порядок сохранённых опций не зависит от текста их подписи.
  return [...choices]
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((choice) => ({
      key: choice.id,
      id: choice.id,
      label: choice.portionLabel,
      price: String(choice.price),
    }));
}

export function createEmptyChoiceDraft(): CatalogChoiceDraft {
  return {
    key: globalThis.crypto.randomUUID(),
    id: null,
    label: "",
    price: "",
  };
}
