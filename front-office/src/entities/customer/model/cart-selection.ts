import { isRecord } from "@/shared/api/client";
import type { CreateOrderItem } from "@/shared/api/orders.api";
import type { PublicMenuProduct } from "@/shared/api/public-menu.api";
import { getCartItemTotals } from "./cart-line-total";
import type { CartItem, ConfiguredCartItemDraft } from "./customer.types";
import { getCartAddons, toCartItemDraft } from "./product-configuration";

export function cartSelection(item: ConfiguredCartItemDraft): CreateOrderItem {
  return {
    modifierOptionIds: item.selectedModifierOptions.map(({ id }) => id),
    productId: item.productId,
    quantity: item.quantity,
    ...(item.selectedPriceChoice
      ? { priceChoiceId: item.selectedPriceChoice.id }
      : {}),
  };
}

// Смена порядка групп в меню не меняет выбор и не должна мешать очистке корзины после оформления.
export function serializeSelections(items: readonly CreateOrderItem[]): string {
  return JSON.stringify(
    items.map(({ productId, priceChoiceId, quantity, modifierOptionIds }) => ({
      productId,
      priceChoiceId,
      quantity,
      modifierOptionIds: [...modifierOptionIds].sort(),
    })),
  );
}

export function isCartSelection(value: unknown): value is CreateOrderItem {
  return (
    isRecord(value) &&
    isId(value.productId) &&
    (value.priceChoiceId === undefined || isId(value.priceChoiceId)) &&
    typeof value.quantity === "number" &&
    Number.isSafeInteger(value.quantity) &&
    value.quantity > 0 &&
    Array.isArray(value.modifierOptionIds) &&
    value.modifierOptionIds.every(isId) &&
    new Set(value.modifierOptionIds).size === value.modifierOptionIds.length
  );
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

export function selectionConfiguration(
  selection: CreateOrderItem,
  product: PublicMenuProduct,
) {
  const chosen = new Set(selection.modifierOptionIds);

  return {
    product,
    quantity: selection.quantity,
    selectedPriceChoiceId: selection.priceChoiceId ?? null,
    selectedModifierGroups: product.modifierGroups.map((group) => ({
      groupId: group.id,
      optionIds: group.options
        .filter((option) => option.isAvailable && chosen.has(option.id))
        .map(({ id }) => id),
    })),
  };
}

export function availableSelection(
  selection: CreateOrderItem,
  product: PublicMenuProduct,
) {
  const draft = toCartItemDraft(selectionConfiguration(selection, product));

  return draft &&
    draft.selectedPriceChoice?.id === selection.priceChoiceId &&
    draft.selectedModifierOptions.length === selection.modifierOptionIds.length
    ? draft
    : null;
}

// Даже если напиток убрали из меню, покупатель должен иметь возможность удалить его из корзины.
export function resolveSelection(
  selection: CreateOrderItem,
  id: string,
  product?: PublicMenuProduct,
): CartItem {
  const { productId, priceChoiceId, quantity, modifierOptionIds } = selection;
  const draft = product && availableSelection(selection, product);

  if (draft) {
    return { ...draft, id };
  }

  const groups = product?.modifierGroups ?? [];
  const selectedModifierOptions = modifierOptionIds.map((optionId) => {
    const group = groups.find((candidate) =>
      candidate.options.some((o) => o.id === optionId),
    );
    const option = group?.options.find((o) => o.id === optionId);

    return {
      id: optionId,
      groupId: group?.id ?? "",
      name: option?.name ?? "Недоступная добавка",
      priceDelta: option?.priceDelta ?? 0,
    };
  });

  const base = {
    id,
    productId,
    quantity,
    productName: product?.name ?? "Товар вне меню",
    selectedModifierOptions,
    addons: getCartAddons(selectedModifierOptions),
    ...getCartItemTotals(0, quantity),
  };

  if (!priceChoiceId) {
    return {
      ...base,
      type: "OTHER",
      portionLabel: product?.portionLabel ?? null,
    };
  }

  const choice = product?.priceChoices.find(
    (candidate) => candidate.id === priceChoiceId,
  );
  const portionLabel = choice?.portionLabel ?? "";

  return {
    ...base,
    type: "PRICED",
    price: 0,
    portionLabel,
    selectedPriceChoice: {
      id: priceChoiceId,
      price: choice?.price ?? 0,
      portionLabel,
    },
  };
}
