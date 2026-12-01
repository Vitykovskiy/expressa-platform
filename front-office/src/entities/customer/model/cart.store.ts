import { defineStore } from "pinia";

import {
  cartConfigurationSeparator,
  cartStorageKey,
  cartStoreId,
  configuredCartProductTypes,
  legacyCartStorageKey,
  maximumCartPositionQuantity,
} from "./cart.store.constants";
import type {
  CartState,
  CartStorage,
  RepeatResult,
  RepeatWarning,
} from "./cart.store.types";
import type {
  CartItem,
  ConfiguredCartItemDraft,
  OtherCartItem,
  PricedCartItem,
} from "./customer.types";
import { isRetiredModifierOption } from "./retired-modifier-options";

export const useCartStore = defineStore(cartStoreId, {
  state: (): CartState => ({
    items: [],
    repeatResult: null,
    repeatWarnings: [],
  }),
  getters: {
    itemCount: (state) => state.items.length,
    hasOversizedPosition: (state) =>
      state.items.some((item) => item.quantity > maximumCartPositionQuantity),
    total: (state) =>
      state.items.reduce((total, item) => total + getLineTotal(item), 0),
  },
  actions: {
    addConfigured(
      item: ConfiguredCartItemDraft,
      storage: CartStorage = localStorage,
    ): void {
      const configurationId = createCartItemId(item);
      const currentItems = removeRetiredModifierOptions(this.items);
      const existingItem = currentItems.find(
        (cartItem) =>
          isConfiguredCartItem(cartItem) &&
          createCartItemId(cartItem) === configurationId,
      );

      if (existingItem === undefined) {
        const nextItem = createConfiguredCartItem(
          item,
          createAvailableCartItemId(configurationId, currentItems),
        );

        this.replace([...currentItems, nextItem], storage);

        return;
      }

      const quantity = existingItem.quantity + item.quantity;
      const mergedItem = {
        ...item,
        id: existingItem.id,
        quantity,
        lineTotal: item.unitTotal * quantity,
        lineTotalRub: item.unitTotal * quantity,
      };

      this.replace(
        currentItems.map((cartItem) =>
          cartItem.id === existingItem.id ? mergedItem : cartItem,
        ),
        storage,
      );
    },
    updateConfigured(
      itemId: string,
      draft: ConfiguredCartItemDraft,
      storage: CartStorage = localStorage,
    ): boolean {
      const target = this.items.find((item) => item.id === itemId);

      if (target === undefined || target.productId !== draft.productId) {
        return false;
      }

      const configurationId = createCartItemId(draft);
      const matchingItems = this.items.filter(
        (item) =>
          item.id !== itemId && createCartItemId(item) === configurationId,
      );
      const matchingIds = new Set(matchingItems.map((item) => item.id));
      const quantity = matchingItems.reduce(
        (total, item) => total + item.quantity,
        draft.quantity,
      );
      const updatedItem = normalizeCartItem({ ...draft, id: itemId, quantity });

      this.replace(
        this.items.flatMap((item) => {
          if (item.id === itemId) {
            return [updatedItem];
          }

          return matchingIds.has(item.id) ? [] : [item];
        }),
        storage,
      );

      return true;
    },
    restore(storage: CartStorage = localStorage): void {
      this.clearRepeatWarnings();
      storage.removeItem(legacyCartStorageKey);
      const value = storage.getItem(cartStorageKey);

      if (value === null) {
        return;
      }

      try {
        const parsed: unknown = JSON.parse(value);

        if (!isCartItems(parsed)) {
          storage.removeItem(cartStorageKey);

          return;
        }

        this.items = parsed;
      } catch {
        storage.removeItem(cartStorageKey);
      }
    },
    discardRetiredOptions(storage: CartStorage = localStorage): void {
      const nextItems = removeRetiredModifierOptions(this.items);

      if (nextItems !== this.items) {
        persistCartItems(nextItems, storage);
        this.items = nextItems;
      }
    },
    replace(items: CartItem[], storage: CartStorage = localStorage): void {
      const nextItems = items.map(normalizeCartItem);

      persistCartItems(nextItems, storage);
      this.items = nextItems;
      this.clearRepeatWarnings();
    },
    clear(storage: CartStorage = localStorage): void {
      this.items = [];
      this.clearRepeatWarnings();
      storage.removeItem(cartStorageKey);
    },
    applyRepeat(
      items: CartItem[],
      warnings: RepeatWarning[] = [],
      resultOrStorage: RepeatResult | CartStorage | null = null,
      storage: CartStorage = localStorage,
    ): void {
      const result = isRepeatResult(resultOrStorage) ? resultOrStorage : null;
      const targetStorage = isCartStorage(resultOrStorage)
        ? resultOrStorage
        : storage;

      this.repeatWarnings = warnings.map((warning) => ({ ...warning }));
      this.repeatResult = result === null ? null : { ...result };

      this.items = mergeEqualConfigurations(items.map(normalizeCartItem));
      this.persist(targetStorage);
    },
    clearRepeatWarnings(): void {
      this.repeatResult = null;
      this.repeatWarnings = [];
    },
    persist(storage: CartStorage = localStorage): void {
      persistCartItems(this.items, storage);
    },
  },
});

function persistCartItems(items: CartItem[], storage: CartStorage): void {
  storage.setItem(cartStorageKey, JSON.stringify(items));
}

function isCartItems(value: unknown): value is CartItem[] {
  return Array.isArray(value) && value.every(isCartItem);
}

function isCartItem(value: unknown): value is CartItem {
  return isConfiguredCartItem(value);
}

function isConfiguredCartItem(
  value: unknown,
): value is PricedCartItem | OtherCartItem {
  if (!isConfiguredCartItemShape(value)) {
    return false;
  }

  return value.lineTotal === value.unitTotal * value.quantity;
}

function isConfiguredCartItemShape(
  value: unknown,
): value is PricedCartItem | OtherCartItem {
  if (!isRecord(value) || typeof value.id !== "string") {
    return false;
  }

  if (!isConfiguredCartItemBase(value)) {
    return false;
  }

  if (value.type === "PRICED") {
    return (
      isRecord(value.selectedPriceChoice) &&
      typeof value.selectedPriceChoice.id === "string" &&
      typeof value.selectedPriceChoice.portionLabel === "string" &&
      isNonNegativeInteger(value.selectedPriceChoice.price) &&
      typeof value.portionLabel === "string" &&
      value.portionLabel === value.selectedPriceChoice.portionLabel &&
      isNonNegativeInteger(value.price) &&
      value.price === value.unitTotal
    );
  }

  return (
    value.type === configuredCartProductTypes[1] &&
    value.selectedPriceChoice === undefined
  );
}

function isConfiguredCartItemBase(value: Record<string, unknown>): boolean {
  return (
    typeof value.productId === "string" &&
    typeof value.productName === "string" &&
    isAddons(value.addons) &&
    isPositiveInteger(value.quantity) &&
    isNonNegativeInteger(value.lineTotalRub) &&
    isInteger(value.unitTotal) &&
    isInteger(value.lineTotal) &&
    value.lineTotalRub === value.lineTotal &&
    isSelectedModifierOptions(value.selectedModifierOptions)
  );
}

function isSelectedModifierOptions(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (option) =>
        isRecord(option) &&
        typeof option.groupId === "string" &&
        typeof option.id === "string" &&
        typeof option.name === "string" &&
        isInteger(option.priceDelta),
    )
  );
}

function isAddons(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (addon) =>
        isRecord(addon) &&
        typeof addon.id === "string" &&
        typeof addon.name === "string" &&
        isInteger(addon.priceRub),
    )
  );
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return isInteger(value) && value >= 0;
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRepeatResult(value: unknown): value is RepeatResult {
  return (
    isRecord(value) &&
    isNonNegativeInteger(value.addedPositionCount) &&
    isNonNegativeInteger(value.requestedPositionCount) &&
    value.addedPositionCount <= value.requestedPositionCount
  );
}

function isCartStorage(value: unknown): value is CartStorage {
  return (
    isRecord(value) &&
    typeof value.getItem === "function" &&
    typeof value.removeItem === "function" &&
    typeof value.setItem === "function"
  );
}

function createConfiguredCartItem(
  item: ConfiguredCartItemDraft,
  id: string,
): CartItem {
  return { ...item, id };
}

function createCartItemId(item: ConfiguredCartItemDraft): string {
  return [
    item.productId,
    item.type === "PRICED"
      ? (item.selectedPriceChoice?.id ?? "direct")
      : item.type,
    ...item.selectedModifierOptions.map((option) => option.id).sort(),
  ].join(cartConfigurationSeparator);
}

function getLineTotal(item: CartItem): number {
  return item.lineTotal;
}

function createAvailableCartItemId(
  configurationId: string,
  items: CartItem[],
): string {
  if (!items.some((item) => item.id === configurationId)) {
    return configurationId;
  }

  let suffix = 2;
  let itemId = `${configurationId}${cartConfigurationSeparator}${suffix}`;

  while (items.some((item) => item.id === itemId)) {
    suffix += 1;
    itemId = `${configurationId}${cartConfigurationSeparator}${suffix}`;
  }

  return itemId;
}

function normalizeCartItem(item: CartItem): CartItem {
  if (!isConfiguredCartItemShape(item)) {
    return item;
  }

  const lineTotal = item.unitTotal * item.quantity;

  return {
    ...item,
    lineTotal,
    lineTotalRub: lineTotal,
  };
}

function removeRetiredModifierOptions(items: CartItem[]): CartItem[] {
  const updated = items.map((item) => {
    const options = item.selectedModifierOptions.filter(
      ({ id, priceDelta }) => !isRetiredModifierOption(id, priceDelta),
    );

    return options.length === item.selectedModifierOptions.length
      ? item
      : {
          ...item,
          selectedModifierOptions: options,
          addons: item.addons.filter(
            ({ id, priceRub }) => !isRetiredModifierOption(id, priceRub),
          ),
        };
  });

  return updated.some((item, index) => item !== items[index])
    ? mergeEqualConfigurations(updated)
    : items;
}

function mergeEqualConfigurations(items: CartItem[]): CartItem[] {
  const byConfiguration = new Map<string, CartItem>();

  for (const item of items) {
    const key = createCartItemId(item);
    const previous = byConfiguration.get(key);

    byConfiguration.set(
      key,
      previous === undefined
        ? item
        : normalizeCartItem({
            ...item,
            id: previous.id,
            quantity: previous.quantity + item.quantity,
          }),
    );
  }

  return [...byConfiguration.values()];
}
