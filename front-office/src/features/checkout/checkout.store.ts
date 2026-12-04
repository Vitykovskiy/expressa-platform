import { defineStore } from "pinia";

import type { CartItem } from "@/entities/customer/model/customer.types";
import { ApiError } from "@/shared/api/client";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import type {
  CreateOrderItem,
  CreateOrderRequest,
} from "@/shared/api/orders.api";
import { canonicalUtcPattern } from "@/shared/api/pickup-slots.api.constants";
import {
  checkoutAttemptKeyPattern,
  checkoutAttemptStorageKey,
  checkoutErrorCodes,
  checkoutMessages,
  checkoutStatuses,
  checkoutStoreId,
  initialCheckoutState,
} from "./checkout.store.constants";
import { getCheckoutStoreDependencies } from "./checkout.store.dependencies";
import type {
  CheckoutAttempt,
  CheckoutErrorCode,
  CheckoutSubmission,
  StoredCheckoutAttempt,
} from "./checkout.store.types";

export const useCheckoutStore = defineStore(checkoutStoreId, {
  state: () => ({ ...initialCheckoutState }),
  actions: {
    hasPendingAttemptFor(customerId: string | undefined): boolean {
      return this.attempt !== null && this.attempt.customerId === customerId;
    },
    restoreAttempt(customerId: string, cartItems: readonly CartItem[]): void {
      if (this.attempt !== null || cartItems.length === 0) {
        return;
      }

      const stored = readStoredAttempt();

      if (
        stored === null ||
        stored.customerId !== customerId ||
        stored.cartFingerprint !== getCartFingerprint(cartItems)
      ) {
        return;
      }

      const request = createCheckoutRequest(
        cartItems,
        stored.expectedTotal,
        stored.pickupSlotStart,
      );

      if (request === null) {
        return;
      }

      this.attempt = createAttempt(
        request,
        cartItems,
        customerId,
        stored.idempotencyKey,
      );
      this.reconfirmedTotal =
        stored.expectedTotal === getCartTotal(cartItems)
          ? null
          : stored.expectedTotal;
      this.setError(checkoutErrorCodes.network, checkoutMessages.retryFailed);
    },
    clearAttempt(): void {
      Object.assign(this, initialCheckoutState);
      removeStoredAttempt();
    },
    submit(submission: CheckoutSubmission): Promise<void> {
      if (this.submitPromise !== null) {
        return this.submitPromise;
      }

      if (
        this.hasPendingAttemptFor(submission.customerId) &&
        this.errorCode === checkoutErrorCodes.network
      ) {
        return this.send(submission.accessToken);
      }

      const expectedTotal =
        this.status === checkoutStatuses.reconfirmationRequired
          ? this.reconfirmedTotal
          : undefined;
      const request = createCheckoutRequest(
        submission.cartItems,
        expectedTotal,
        submission.pickupSlotStart,
      );

      if (request === null) {
        this.setError(
          checkoutErrorCodes.invalidCart,
          checkoutMessages.invalidCart,
        );

        return Promise.resolve();
      }

      this.attempt = createAttempt(
        request,
        submission.cartItems,
        submission.customerId,
      );
      persistAttempt(this.attempt, submission.cartItems);

      return this.send(submission.accessToken);
    },
    resetAfterCartChange(): void {
      if (this.attempt === null) {
        Object.assign(this, initialCheckoutState, {
          unavailableCartItemIds: this.unavailableCartItemIds,
        });
      }
    },
    setError(code: CheckoutErrorCode, message: string): void {
      this.errorCode = code;
      this.errorMessage = message;
      this.order = null;
      this.status = checkoutStatuses.error;
      this.unavailableCartItemIds = [];
    },
    send(accessToken: string): Promise<void> {
      const attempt = this.attempt;

      if (attempt === null) {
        return Promise.resolve();
      }

      this.status = checkoutStatuses.submitting;
      this.errorCode = null;
      this.errorMessage = null;
      this.sessionRefreshRequired = false;
      this.unavailableCartItemIds = [];

      const submitPromise = getCheckoutStoreDependencies()
        .ordersApi.createOrder(
          accessToken,
          attempt.request,
          attempt.idempotencyKey,
        )
        .then((order) => {
          if (this.attempt !== attempt) {
            return;
          }

          this.order = order;
          this.status = checkoutStatuses.succeeded;
          this.attempt = null;
        })
        .catch((error: unknown) => {
          if (this.attempt === attempt) {
            this.handleError(error, attempt);
          }
        })
        .finally(() => {
          if (this.submitPromise === submitPromise) {
            this.submitPromise = null;
          }
        });

      this.submitPromise = submitPromise;

      return submitPromise;
    },
    handleError(error: unknown, attempt: CheckoutAttempt): void {
      if (!(error instanceof ApiError)) {
        this.setError(checkoutErrorCodes.network, checkoutMessages.retryFailed);

        return;
      }

      this.sessionRefreshRequired = error.status === 401;
      const outcomeUnknown =
        error.code === checkoutErrorCodes.network ||
        error.status === null ||
        this.sessionRefreshRequired ||
        error.status === 408 ||
        error.status === 429 ||
        error.status >= 500 ||
        (error.status >= 200 && error.status < 300);

      if (outcomeUnknown) {
        this.setError(checkoutErrorCodes.network, checkoutMessages.retryFailed);

        return;
      }

      this.attempt = null;
      removeStoredAttempt();
      this.reconfirmedTotal = null;

      if (error.code === checkoutErrorCodes.totalChanged) {
        const total = getTotal(error.details);

        if (total !== null) {
          this.errorCode = checkoutErrorCodes.totalChanged;
          this.errorMessage = checkoutMessages.totalChanged;
          this.order = null;
          this.reconfirmedTotal = total;
          this.status = checkoutStatuses.reconfirmationRequired;
          this.unavailableCartItemIds = [];

          return;
        }
      }

      if (error.code === checkoutErrorCodes.itemUnavailable) {
        this.setError(
          checkoutErrorCodes.itemUnavailable,
          checkoutMessages.itemUnavailable,
        );
        this.unavailableCartItemIds = getUnavailableCartItemIds(
          error.details,
          attempt.cartItemIdsByAddressableId,
        );

        return;
      }

      if (error.code === checkoutErrorCodes.intakeClosed) {
        this.setError(
          checkoutErrorCodes.intakeClosed,
          checkoutMessages.intakeClosed,
        );

        return;
      }

      if (error.code === checkoutErrorCodes.pickupUnavailable) {
        this.rejectedPickupSlotStart = attempt.request.pickupSlotStart ?? null;
        this.setError(
          checkoutErrorCodes.pickupUnavailable,
          checkoutMessages.pickupUnavailable,
        );

        return;
      }

      if (error.code === checkoutErrorCodes.capacityUnavailable) {
        this.setError(
          checkoutErrorCodes.capacityUnavailable,
          checkoutMessages.capacityUnavailable,
        );

        return;
      }

      this.setError(
        checkoutErrorCodes.unknown,
        getCustomerErrorMessage(error, checkoutMessages.orderFailed),
      );
    },
  },
});

function createCheckoutRequest(
  cartItems: readonly CartItem[],
  expectedTotal?: number | null,
  pickupSlotStart?: string,
): CreateOrderRequest | null {
  const items: CreateOrderItem[] = [];

  for (const cartItem of cartItems) {
    const item = toCheckoutRequestItem(cartItem);

    if (item === null) {
      return null;
    }

    items.push(item);
  }

  const total = expectedTotal ?? getCartTotal(cartItems);

  if (!isNonNegativeInteger(total) || items.length === 0) {
    return null;
  }

  return {
    expectedTotal: total,
    items,
    ...(pickupSlotStart === undefined ? {} : { pickupSlotStart }),
  };
}

function createAttempt(
  request: CreateOrderRequest,
  cartItems: readonly CartItem[],
  customerId: string,
  idempotencyKey = getCheckoutStoreDependencies().createIdempotencyKey(),
): CheckoutAttempt {
  return {
    customerId,
    cartItemIdsByAddressableId: cartItems.reduce<Record<string, string[]>>(
      (result, item) => {
        for (const id of getAddressableIds(item)) {
          const cartItemIds = result[id] ?? [];

          cartItemIds.push(item.id);
          result[id] = cartItemIds;
        }

        return result;
      },
      {},
    ),
    idempotencyKey,
    request,
  };
}

function getCartFingerprint(cartItems: readonly CartItem[]): string | null {
  const request = createCheckoutRequest(cartItems);

  return request === null
    ? null
    : JSON.stringify({ request, ids: cartItems.map((item) => item.id) });
}

function persistAttempt(
  attempt: CheckoutAttempt,
  cartItems: readonly CartItem[],
): void {
  const cartFingerprint = getCartFingerprint(cartItems);

  if (cartFingerprint === null) {
    return;
  }

  const stored: StoredCheckoutAttempt = {
    customerId: attempt.customerId,
    cartFingerprint,
    idempotencyKey: attempt.idempotencyKey,
    expectedTotal: attempt.request.expectedTotal,
    pickupSlotStart: attempt.request.pickupSlotStart,
  };

  try {
    sessionStorage.setItem(checkoutAttemptStorageKey, JSON.stringify(stored));
  } catch {
    // Если хранилище заблокировано, повтор доступен до перезагрузки вкладки.
  }
}

function readStoredAttempt(): StoredCheckoutAttempt | null {
  try {
    const serialized = sessionStorage.getItem(checkoutAttemptStorageKey);
    const value: unknown = serialized === null ? null : JSON.parse(serialized);

    if (isStoredCheckoutAttempt(value)) {
      return value;
    }
  } catch {
    return null;
  }

  return null;
}

function removeStoredAttempt(): void {
  try {
    sessionStorage.removeItem(checkoutAttemptStorageKey);
  } catch {
    // Заблокированное хранилище не мешает выполнению сценария.
  }
}

function isStoredCheckoutAttempt(
  value: unknown,
): value is StoredCheckoutAttempt {
  return (
    isRecord(value) &&
    isNonEmptyString(value.customerId) &&
    isNonEmptyString(value.cartFingerprint) &&
    typeof value.idempotencyKey === "string" &&
    checkoutAttemptKeyPattern.test(value.idempotencyKey) &&
    isNonNegativeInteger(value.expectedTotal) &&
    (value.pickupSlotStart === undefined ||
      (typeof value.pickupSlotStart === "string" &&
        canonicalUtcPattern.test(value.pickupSlotStart) &&
        Number.isFinite(Date.parse(value.pickupSlotStart)) &&
        new Date(value.pickupSlotStart).toISOString() ===
          value.pickupSlotStart))
  );
}

function getAddressableIds(item: CartItem): string[] {
  return [
    item.productId,
    ...(item.type === "PRICED" && item.selectedPriceChoice !== null
      ? [item.selectedPriceChoice.id]
      : []),
    ...item.selectedModifierOptions.map((option) => option.id),
  ];
}

function toCheckoutRequestItem(cartItem: CartItem): CreateOrderItem | null {
  if (!isPersistedCartItem(cartItem)) {
    return null;
  }

  return {
    modifierOptionIds: cartItem.selectedModifierOptions.map(
      (option) => option.id,
    ),
    productId: cartItem.productId,
    quantity: cartItem.quantity,
    ...(cartItem.type === "PRICED" && cartItem.selectedPriceChoice !== null
      ? { priceChoiceId: cartItem.selectedPriceChoice.id }
      : {}),
  };
}

function isPersistedCartItem(value: CartItem): boolean {
  if (value.type !== "PRICED" && value.type !== "OTHER") {
    return false;
  }

  if (
    !isNonEmptyString(value.productId) ||
    !isPositiveInteger(value.quantity) ||
    !isNonNegativeInteger(value.unitTotal) ||
    value.lineTotal !== value.unitTotal * value.quantity
  ) {
    return false;
  }

  if (
    !value.selectedModifierOptions.every((option) =>
      isNonEmptyString(option.id),
    )
  ) {
    return false;
  }

  return value.type === "PRICED"
    ? value.selectedPriceChoice !== null &&
        isNonEmptyString(value.selectedPriceChoice.id)
    : true;
}

function getCartTotal(cartItems: readonly CartItem[]): number | null {
  const total = cartItems.reduce((total, item) => total + item.lineTotal, 0);

  return isNonNegativeInteger(total) ? total : null;
}

function getTotal(details: unknown): number | null {
  if (!isRecord(details) || !isNonNegativeInteger(details.total)) {
    return null;
  }

  return details.total;
}

function getUnavailableCartItemIds(
  details: unknown,
  cartItemIdsByAddressableId: Record<string, string[]>,
): string[] {
  if (!isRecord(details) || !isNonEmptyString(details.itemId)) {
    return [];
  }

  return cartItemIdsByAddressableId[details.itemId] ?? [];
}

function isPositiveInteger(value: unknown): value is number {
  return isNonNegativeInteger(value) && value > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
