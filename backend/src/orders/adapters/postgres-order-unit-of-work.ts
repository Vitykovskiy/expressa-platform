import type { OrderPorts } from "./postgres-order-unit-of-work.types";
import {
  readPickupAvailability,
  readPickupCandidatesForAllocation,
} from "./postgres-pickup-slots";
import type { CustomerPickupSlots } from "../application/pickup-slots.types";
import { readOrderMetadata } from "./order-metadata";
import {
  catalogAdvisoryLockKey,
  publicMenuAdvisoryLockSql,
} from "../../catalog/adapters/catalog-advisory-lock.constants";
import { acceptsNewOrdersSettingKey } from "../../catalog/domain/catalog.constants";
import { checkoutPostgresClient } from "../../platform/database/postgres-client-lease";
import { createOrderFingerprint } from "../domain/order-fingerprint";
import { revalidateOrder } from "../domain/order-revalidation";
import {
  CustomerOrderBlockedError,
  OrderCapacityUnavailableError,
  IdempotencyKeyReusedError,
  PickupSlotUnavailableError,
} from "../domain/order.errors";
import type {
  OrderCatalog,
  OrderCatalogModifierGroup,
  OrderCatalogModifierOption,
  OrderCatalogProduct,
  OrderCatalogPriceChoice,
  OrderRevalidationResult,
  OrderSnapshotItem,
} from "../domain/order.types";
import type {
  CreateOrderCommand,
  CreateOrderResult,
  StoredOrder,
} from "../application/order-unit-of-work.types";
import type {
  AllocatedPickupSlot,
  PostgresOrderUnitOfWorkDependencies,
  TransactionClient,
} from "./postgres-order-unit-of-work.types";
import { idempotencyLockSql } from "./postgres-order-unit-of-work.constants";
import {
  invalidOrderRowField,
  readInteger,
  readNonNegativeInteger,
  readNullableString,
  readOrderStage,
  readPositiveInteger,
  readString,
} from "./order-row";
import type { OrderRow } from "./order-row.types";
import {
  groupOrderSnapshotModifiers,
  parseOrderSnapshotItem,
} from "./order-snapshot-row";
import {
  queryOrderSnapshotItems,
  queryOrderSnapshotModifiers,
} from "./postgres-order-snapshot";

export class PostgresOrderUnitOfWork implements OrderPorts {
  constructor(
    private readonly dependencies: PostgresOrderUnitOfWorkDependencies,
  ) {}

  createOrder(command: CreateOrderCommand): Promise<CreateOrderResult> {
    return this.runOrderTransaction("write", (client) =>
      this.createOrReplayOrder(client, command),
    );
  }

  readPickupSlots(): Promise<CustomerPickupSlots> {
    return this.runOrderTransaction("read-only", (client) =>
      readPickupAvailability(client),
    );
  }

  private async runOrderTransaction<Result>(
    mode: "write" | "read-only",
    operation: (client: TransactionClient) => Promise<Result>,
  ): Promise<Result> {
    const lease = await checkoutPostgresClient(this.dependencies.pool);
    const { client } = lease;
    let discardClient = false;

    try {
      lease.throwIfConnectionFailed();
      await client.query(
        mode === "read-only"
          ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY"
          : "BEGIN",
      );

      lease.throwIfConnectionFailed();
      const result = await operation(client);

      await lease.commit();

      return result;
    } catch (error) {
      if (lease.commitOutcomeUnknown) {
        throw error;
      }

      const connectionFailure = lease.connectionFailure;

      if (connectionFailure !== undefined) {
        if (error !== connectionFailure) {
          throw new AggregateError(
            [connectionFailure, error],
            "Order transaction lost its connection",
            { cause: connectionFailure },
          );
        }

        throw connectionFailure;
      }

      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        discardClient = true;
        throw new AggregateError(
          [error, rollbackError],
          "Order transaction rollback failed",
          { cause: error },
        );
      }

      throw error;
    } finally {
      lease.release(discardClient);
    }
  }

  private async createOrReplayOrder(
    client: TransactionClient,
    command: CreateOrderCommand,
  ): Promise<CreateOrderResult> {
    await client.query(idempotencyLockSql, [
      command.customerId + ":" + command.idempotencyKey,
    ]);
    const fingerprint = createOrderFingerprint(command.request);
    const existingOrder = await findOrderByIdempotencyKey(
      client,
      command.customerId,
      command.idempotencyKey,
    );

    if (existingOrder !== null) {
      if (existingOrder.fingerprint !== fingerprint) {
        throw new IdempotencyKeyReusedError();
      }

      return { order: existingOrder.order, replayed: true };
    }

    await lockCustomerOrderAdmission(client, command.customerId);
    await client.query(publicMenuAdvisoryLockSql, [catalogAdvisoryLockKey]);
    const catalog = await readCurrentCatalog(
      client,
      command.request.items.map((item) => item.productId),
    );
    const snapshot = revalidateOrder(command.request, catalog);
    const allocation = await this.allocatePickupSlot(
      client,
      command.request.pickupSlotStart,
    );
    const insertedOrderId = await insertOrder(
      client,
      command,
      fingerprint,
      snapshot,
      allocation,
    );
    const persistedOrder = await findOrderByIdempotencyKey(
      client,
      command.customerId,
      command.idempotencyKey,
    );

    if (
      persistedOrder === null ||
      persistedOrder.order.id !== insertedOrderId
    ) {
      throw new Error("PostgreSQL did not persist created order");
    }

    return { order: persistedOrder.order, replayed: false };
  }

  private async allocatePickupSlot(
    client: TransactionClient,
    requestedStart?: string,
  ): Promise<AllocatedPickupSlot> {
    // Общая блокировка settings сериализует автоматический и явный выбор.
    const candidates = await readPickupCandidatesForAllocation(client);
    const selected =
      requestedStart === undefined
        ? candidates.slots.find((slot) => slot.available)
        : candidates.slots.find(
            (slot) =>
              slot.startsAt.toISOString() === requestedStart && slot.available,
          );

    if (selected === undefined) {
      if (requestedStart !== undefined) {
        throw new PickupSlotUnavailableError();
      }

      throw new OrderCapacityUnavailableError();
    }

    return {
      pickupSlot: { startsAt: selected.startsAt, endsAt: selected.endsAt },
      serviceDay: candidates.serviceDay,
    };
  }
}

async function lockCustomerOrderAdmission(
  client: TransactionClient,
  customerId: string,
): Promise<void> {
  // Модерация блокирует ту же строку; удерживаем её до фиксации заказа.
  const result = await client.query<OrderRow>(
    `SELECT blocked_at IS NOT NULL AS blocked FROM users
     WHERE id = $1 AND account_context = 'customer' FOR UPDATE`,
    [customerId],
  );
  const blocked = result.rows[0]?.blocked;

  if (typeof blocked !== "boolean") {
    throw new Error("Missing customer order admission state.");
  }

  if (blocked) {
    throw new CustomerOrderBlockedError();
  }
}

async function findOrderByIdempotencyKey(
  client: TransactionClient,
  customerId: string,
  idempotencyKey: string,
): Promise<{ fingerprint: string; order: StoredOrder } | null> {
  const result = await client.query<OrderRow>(
    `SELECT id, number, stage, total, request_fingerprint, customer_comment, pickup_slot_start, pickup_slot_end, rejected_at, rejection_reason, rejected_by
     FROM orders
     WHERE customer_id = $1 AND idempotency_key = $2`,
    [customerId, idempotencyKey],
  );
  const row = result.rows[0];

  if (row === undefined) {
    return null;
  }

  if (result.rows.length !== 1) {
    throw new Error("Invalid PostgreSQL idempotency result");
  }

  const id = readString(row, "id");
  const fingerprint = readString(row, "request_fingerprint");
  const items = await readSnapshotItems(client, id);

  return {
    fingerprint,
    order: {
      ...readOrderMetadata(row),
      id,
      number: readString(row, "number"),
      stage: readOrderStage(row, "stage"),
      total: readNonNegativeInteger(row, "total"),
      items,
    },
  };
}

async function readSnapshotItems(
  client: TransactionClient,
  orderId: string,
): Promise<readonly OrderSnapshotItem[]> {
  const items = await queryOrderSnapshotItems(client, orderId);
  const modifiers = await queryOrderSnapshotModifiers(client, orderId);
  const modifiersByItemId = groupOrderSnapshotModifiers(modifiers.rows);

  // При восстановлении снимка сначала проверяем ID строки, затем поля товара.
  return items.rows.map((row) => {
    const itemId = readString(row, "id");

    return {
      ...parseOrderSnapshotItem(row),
      modifiers: modifiersByItemId.get(itemId) ?? [],
    };
  });
}

async function readCurrentCatalog(
  client: TransactionClient,
  productIds: readonly string[],
): Promise<OrderCatalog> {
  const [setting, products, choices, groups, options] = await Promise.all([
    client.query<OrderRow>(
      `SELECT value FROM service_settings WHERE key = $1`,
      [acceptsNewOrdersSettingKey],
    ),
    client.query<OrderRow>(
      `SELECT products.id, products.category_id, products.name, products.price, products.portion_label, products.is_available
       FROM products
       JOIN categories ON categories.id = products.category_id
       WHERE products.archived_at IS NULL AND products.is_active
         AND categories.archived_at IS NULL AND categories.is_active
         AND products.id = ANY($1)`,
      [productIds],
    ),
    client.query<OrderRow>(
      `SELECT choices.id, choices.product_id, choices.portion_label, choices.price, choices.is_available
       FROM product_price_choices choices
       JOIN products ON products.id = choices.product_id
       JOIN categories ON categories.id = products.category_id
       WHERE choices.archived_at IS NULL AND products.archived_at IS NULL AND products.is_active
         AND categories.archived_at IS NULL AND categories.is_active
         AND products.id = ANY($1)`,
      [productIds],
    ),
    client.query<OrderRow>(
      `SELECT DISTINCT assignments.category_id, groups.id, groups.selection_type, groups.min_select, groups.max_select
       FROM category_modifier_groups assignments
       JOIN modifier_groups groups ON groups.id = assignments.group_id
       JOIN categories ON categories.id = assignments.category_id
       JOIN products ON products.category_id = categories.id
       WHERE groups.archived_at IS NULL AND groups.is_active
         AND categories.archived_at IS NULL AND categories.is_active
         AND products.archived_at IS NULL AND products.is_active
         AND products.id = ANY($1)
`,
      [productIds],
    ),
    client.query<OrderRow>(
      `SELECT options.group_id, options.id, CASE WHEN groups.display_mode = 'picker' THEN groups.name || ' · ' || options.name ELSE options.name END AS name, options.price_delta, options.is_default, options.is_available
       FROM modifier_options options
       JOIN modifier_groups groups ON groups.id = options.group_id
       WHERE options.archived_at IS NULL AND groups.archived_at IS NULL AND groups.is_active
         AND EXISTS (
           SELECT 1
           FROM category_modifier_groups assignments
           JOIN categories ON categories.id = assignments.category_id
           JOIN products ON products.category_id = categories.id
           WHERE assignments.group_id = options.group_id
             AND categories.archived_at IS NULL AND categories.is_active
             AND products.archived_at IS NULL AND products.is_active
             AND products.id = ANY($1)
         )`,
      [productIds],
    ),
  ]);

  return {
    acceptsNewOrders: readAcceptsNewOrders(setting.rows),
    products: buildCatalogProducts(
      products.rows,
      choices.rows,
      groups.rows,
      options.rows,
    ),
  };
}

function buildCatalogProducts(
  productRows: OrderRow[],
  choiceRows: OrderRow[],
  groupRows: OrderRow[],
  optionRows: OrderRow[],
): readonly OrderCatalogProduct[] {
  const choicesByProductId = new Map<string, OrderCatalogPriceChoice[]>();

  for (const row of choiceRows) {
    const productId = readString(row, "product_id");
    const choices = choicesByProductId.get(productId) ?? [];

    choices.push({
      id: readString(row, "id"),
      portionLabel: readString(row, "portion_label"),
      price: readNonNegativeInteger(row, "price"),
      isAvailable: readBoolean(row, "is_available"),
    });
    choicesByProductId.set(productId, choices);
  }

  const optionsByGroupId = new Map<string, OrderCatalogModifierOption[]>();

  for (const row of optionRows) {
    const groupId = readString(row, "group_id");
    const options = optionsByGroupId.get(groupId) ?? [];

    options.push({
      id: readString(row, "id"),
      name: readString(row, "name"),
      priceDelta: readInteger(row, "price_delta"),
      isDefault: readBoolean(row, "is_default"),
      isAvailable: readBoolean(row, "is_available"),
    });
    optionsByGroupId.set(groupId, options);
  }

  const groupsByCategoryId = new Map<string, OrderCatalogModifierGroup[]>();

  for (const row of groupRows) {
    const categoryId = readString(row, "category_id");
    const groupId = readString(row, "id");
    const groups = groupsByCategoryId.get(categoryId) ?? [];

    groups.push({
      id: groupId,
      selectionType: readSelectionType(row),
      minSelect: readNonNegativeInteger(row, "min_select"),
      maxSelect: readNonNegativeInteger(row, "max_select"),
      options: optionsByGroupId.get(groupId) ?? [],
    });
    groupsByCategoryId.set(categoryId, groups);
  }

  return productRows.map((row) => {
    const productId = readString(row, "id");
    const categoryGroups =
      groupsByCategoryId.get(readString(row, "category_id")) ?? [];

    return {
      id: productId,
      name: readString(row, "name"),
      price: readNullableInteger(row, "price"),
      portionLabel: readNullableString(row, "portion_label"),
      isAvailable: readBoolean(row, "is_available"),
      priceChoices: choicesByProductId.get(productId) ?? [],
      modifierGroups: categoryGroups,
    };
  });
}

async function insertOrder(
  client: TransactionClient,
  command: CreateOrderCommand,
  fingerprint: string,
  snapshot: OrderRevalidationResult,
  { pickupSlot, serviceDay: orderDay }: AllocatedPickupSlot,
): Promise<string> {
  const dailyNumber = await allocateDailyNumber(client, orderDay);
  const number =
    orderDay.replaceAll("-", "") +
    "-" +
    dailyNumber.toString().padStart(3, "0");
  const insertedOrder = await client.query<OrderRow>(
    `INSERT INTO orders (
       number, customer_id, idempotency_key, request_fingerprint, total, order_day, daily_number, pickup_slot_start, pickup_slot_end, customer_comment
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      number,
      command.customerId,
      command.idempotencyKey,
      fingerprint,
      snapshot.total,
      orderDay,
      dailyNumber,
      pickupSlot.startsAt,
      pickupSlot.endsAt,
      command.request.comment ?? null,
    ],
  );
  const row = requireSingleRow(insertedOrder.rows, "order insert");
  const orderId = readString(row, "id");

  for (const [itemSortOrder, item] of snapshot.items.entries()) {
    const insertedItem = await client.query<OrderRow>(
      `INSERT INTO order_items (
         order_id, product_id, price_choice_id, product_name, portion_label, quantity, unit_total, line_total, sort_order
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        orderId,
        item.productId,
        item.priceChoiceId,
        item.productName,
        item.portionLabel,
        item.quantity,
        item.unitTotal,
        item.lineTotal,
        itemSortOrder,
      ],
    );
    const itemId = readString(
      requireSingleRow(insertedItem.rows, "order item insert"),
      "id",
    );

    for (const [modifierSortOrder, modifier] of item.modifiers.entries()) {
      await client.query(
        `INSERT INTO order_item_modifiers (
           order_item_id, modifier_option_id, modifier_name, price_delta, sort_order
         ) VALUES ($1, $2, $3, $4, $5)`,
        [
          itemId,
          modifier.modifierOptionId,
          modifier.modifierName,
          modifier.priceDelta,
          modifierSortOrder,
        ],
      );
    }
  }

  return orderId;
}

async function allocateDailyNumber(
  client: TransactionClient,
  orderDay: string,
): Promise<number> {
  const result = await client.query<OrderRow>(
    `INSERT INTO order_daily_counters (order_day, last_number)
     VALUES ($1, 1)
     ON CONFLICT (order_day) DO UPDATE
       SET last_number = order_daily_counters.last_number + 1
       WHERE order_daily_counters.last_number < 999
     RETURNING last_number`,
    [orderDay],
  );

  return readPositiveInteger(
    requireSingleRow(result.rows, "daily order number"),
    "last_number",
  );
}

function readAcceptsNewOrders(rows: OrderRow[]): boolean {
  return readBoolean(
    requireSingleRow(rows, "accepts_new_orders setting"),
    "value",
  );
}

function readSelectionType(row: OrderRow): "single" | "multiple" {
  const selectionType = readString(row, "selection_type");

  if (selectionType !== "single" && selectionType !== "multiple") {
    throw new Error("Invalid PostgreSQL row field: selection_type");
  }

  return selectionType;
}

function readBoolean(row: OrderRow, key: string): boolean {
  const value = row[key];

  if (typeof value !== "boolean") {
    throw invalidOrderRowField(key);
  }

  return value;
}

function readNullableInteger(row: OrderRow, key: string): number | null {
  return row[key] === null ? null : readInteger(row, key);
}

function requireSingleRow(rows: OrderRow[], context: string): OrderRow {
  if (rows.length !== 1 || rows[0] === undefined) {
    throw new Error("PostgreSQL returned invalid " + context + " row count");
  }

  return rows[0];
}
