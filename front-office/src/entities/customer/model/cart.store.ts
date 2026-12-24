import { defineStore } from "pinia";
import type { PublicMenuProduct } from "@/shared/api/public-menu.api";
import {
  cartSelection,
  isCartSelection,
  resolveSelection,
  serializeSelections,
} from "./cart-selection";

import { calculateCartLineTotal, getCartItemTotals } from "./cart-line-total";
import {
  cartConfigurationSeparator,
  cartStorageKey,
  cartStoreId,
  maximumCartPositionQuantity,
} from "./cart.store.constants";
import type { CartState, CartStorage } from "./cart.store.types";
import type {
  CartItem,
  ConfiguredCartItemDraft,
  OtherCartItem,
  PricedCartItem,
} from "./customer.types";

const cartsWithUnconfirmedLogoutRemoval = new WeakSet<object>();

export const useCartStore = defineStore(cartStoreId, {
  state: (): CartState => ({ items: [], comment: "" }),
  getters: {
    itemCount: (state) => state.items.length,
    hasOversizedPosition: (state) =>
      state.items.some((item) => item.quantity > maximumCartPositionQuantity),
  },
  actions: {
    addConfigured(
      item: ConfiguredCartItemDraft,
      storage: CartStorage = localStorage,
    ): boolean {
      const configurationId = createCartItemId(item);
      const existingItem = this.items.find(
        (cartItem) =>
          isRestorableCartItem(cartItem) &&
          createCartItemId(cartItem) === configurationId,
      );

      if (
        (existingItem?.quantity ?? 0) + item.quantity >
        maximumCartPositionQuantity
      ) {
        return false;
      }

      if (existingItem === undefined) {
        const id = createAvailableCartItemId(configurationId, this.items);

        this.replace([...this.items, { ...item, id }], storage);

        return true;
      }

      const quantity = existingItem.quantity + item.quantity;
      const mergedItem = {
        ...item,
        id: existingItem.id,
        quantity,
        ...getCartItemTotals(item.unitTotal, quantity),
      };

      this.replace(
        this.items.map((cartItem) =>
          cartItem.id === existingItem.id ? mergedItem : cartItem,
        ),
        storage,
      );

      return true;
    },
    refreshFromMenu(products: readonly PublicMenuProduct[]) {
      const byId = new Map(products.map((product) => [product.id, product]));

      this.items = this.items.map((item) =>
        resolveSelection(
          cartSelection(item),
          item.id,
          byId.get(item.productId),
        ),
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

      if (quantity > maximumCartPositionQuantity) {
        return false;
      }

      const updatedItem = { ...draft, id: itemId, quantity };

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
    restore(storage?: CartStorage): void {
      if (
        storage === undefined &&
        cartsWithUnconfirmedLogoutRemoval.has(this)
      ) {
        return;
      }

      let durableStorage: CartStorage;
      let value: string | null;

      try {
        durableStorage = storage ?? localStorage;
        value = durableStorage.getItem(cartStorageKey);
      } catch {
        return;
      }

      if (value === null) {
        return;
      }

      const items = parseStoredCart(value);

      if (items !== null) {
        this.items = items;
        if (serializeCart(items) !== value) {
          try {
            persistCartItems(items, durableStorage);
          } catch {
            // Корзина предыдущей версии остаётся доступной даже при запрете записи.
          }
        }

        return;
      }

      try {
        durableStorage.removeItem(cartStorageKey);
      } catch {
        // Нечитаемая корзина не должна останавливать запуск приложения.
      }
    },
    replace(items: CartItem[], storage: CartStorage = localStorage): void {
      const nextItems = items.map(normalizeCartItem);

      persistCartItems(nextItems, storage);
      this.items = nextItems;
      if (!nextItems.length) {
        this.comment = "";
      }
    },
    clearAfterLogout(): void {
      this.items = [];
      this.comment = "";

      try {
        localStorage.removeItem(cartStorageKey);
        cartsWithUnconfirmedLogoutRemoval.delete(this);
      } catch {
        // До перезагрузки не восстанавливаем корзину завершённого сеанса.
        cartsWithUnconfirmedLogoutRemoval.add(this);
      }
    },
    clearConfirmedPurchase(
      checkedOutCart: string,
      storage?: CartStorage,
    ): boolean {
      if (serializeCart(this.items) === checkedOutCart) {
        this.items = [];
        this.comment = "";
      }

      try {
        const durableStorage = storage ?? localStorage;
        const emptyCart = serializeCart([]);
        const storedCart = durableStorage.getItem(cartStorageKey);

        if (storedCart === null || storedCart === emptyCart) {
          return true;
        }

        if (storedCart !== checkedOutCart) {
          return false;
        }

        try {
          durableStorage.removeItem(cartStorageKey);
        } catch {
          // Не заменяем корзину, которая могла измениться после первой проверки.
          const remainingCart = durableStorage.getItem(cartStorageKey);

          if (remainingCart === null || remainingCart === emptyCart) {
            return true;
          }

          if (remainingCart !== checkedOutCart) {
            return false;
          }

          persistCartItems([], durableStorage);
        }

        return true;
      } catch {
        return false;
      }
    },
    applyRepeat(items: CartItem[], storage: CartStorage = localStorage): void {
      const nextItems = mergeEqualConfigurations(items.map(normalizeCartItem));

      persistCartItems(nextItems, storage);
      this.items = nextItems;
      this.comment = "";
    },
  },
});

function persistCartItems(items: CartItem[], storage: CartStorage): void {
  storage.setItem(cartStorageKey, serializeCart(items));
}

export function serializeCart(items: readonly CartItem[]): string {
  return serializeSelections(items.map(cartSelection));
}

function parseStoredCart(value: string): CartItem[] | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }

  if (!Array.isArray(parsed)) {
    return null;
  }

  if (parsed.every(isCartSelection)) {
    return parsed.map((selection, index) =>
      resolveSelection(selection, `restored-${index}`),
    );
  }

  const items = parsed.map(omitInvalidStoredPortionLabel);

  return items.every(isRestorableCartItem) ? items : null;
}

function omitInvalidStoredPortionLabel(value: unknown): unknown {
  if (
    !isRecord(value) ||
    value.type !== "OTHER" ||
    value.portionLabel === undefined ||
    value.portionLabel === null ||
    typeof value.portionLabel === "string"
  ) {
    return value;
  }

  const item = { ...value };

  delete item.portionLabel;

  return item;
}

function isRestorableCartItem(value: unknown): value is CartItem {
  if (!isConfiguredCartItemShape(value)) {
    return false;
  }

  return (
    value.lineTotal === calculateCartLineTotal(value.unitTotal, value.quantity)
  );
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

  return value.type === "OTHER" && value.selectedPriceChoice === undefined;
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

function createCartItemId(item: ConfiguredCartItemDraft): string {
  // «Обычная» в старой позиции и отсутствие пожелания о температуре равнозначны.
  return [
    item.productId,
    item.type === "PRICED"
      ? (item.selectedPriceChoice?.id ?? "direct")
      : item.type,
    ...item.addons.map((option) => option.id).sort(),
  ].join(cartConfigurationSeparator);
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

  return {
    ...item,
    ...getCartItemTotals(item.unitTotal, item.quantity),
  };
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
