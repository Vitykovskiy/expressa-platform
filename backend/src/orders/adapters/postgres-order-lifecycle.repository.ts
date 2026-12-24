import type { OrderPorts } from "./postgres-order-lifecycle.types";
import { checkoutPostgresClient } from "../../platform/database/postgres-client-lease";
import { sourceOrderTransitions } from "../domain/source-order-policy";
import type { SourceOrderCommand } from "../application/source-order-actions.types";
import type { CancelCustomerOrderCommand } from "../application/cancel-customer-order.types";
import { readOrderMetadata } from "./order-metadata";
import { readOrderPickupMode } from "../domain/order-fingerprint";
import type {
  CustomerOrder,
  CustomerOrdersCursor,
  CustomerOrdersPage,
  ListOrdersQuery,
  TransitionOrderCommand,
} from "../application/order-lifecycle.types";
import {
  OrderNotFoundError,
  OrderStageConflictError,
} from "../domain/order-lifecycle.errors";
import {
  customerOrderCancellationReason,
  orderTransitions,
} from "../domain/order-lifecycle.constants";
import type {
  OrderDetails,
  OrderEvent,
  OrderQueueItem,
} from "../domain/order-lifecycle.types";
import type {
  OrderSnapshotItem,
  OrderSnapshotModifier,
} from "../domain/order.types";
import type {
  OrderActionAudit,
  PostgresOrderLifecycleDependencies,
  Queryable,
  TransactionClient,
} from "./postgres-order-lifecycle.types";
import {
  invalidOrderRowField,
  readNonNegativeInteger,
  readNullableString,
  readOrderStage,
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
import {
  customerOrderHeaderColumns,
  staffOrderEventColumns,
  staffOrderEventSequenceSql,
  staffOrderHeaderColumns,
} from "./postgres-order-lifecycle.constants";

export class PostgresOrderLifecycleRepository implements OrderPorts {
  constructor(
    private readonly dependencies: PostgresOrderLifecycleDependencies,
  ) {}

  async list(query: ListOrdersQuery): Promise<readonly OrderDetails[]> {
    const lease = await checkoutPostgresClient(this.dependencies.pool);
    const { client } = lease;
    let committed = false;

    try {
      lease.throwIfConnectionFailed();
      // Этап, состав и события очереди должны читаться из одного снимка.
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      lease.throwIfConnectionFailed();
      const orders = await readStaffQueue(client, query);

      await lease.commit();
      committed = true;

      return orders;
    } finally {
      // При сбое закрываем сессию чтения без новых SQL на занятом соединении.
      lease.release(!committed);
    }
  }

  async findDetails(orderId: string): Promise<OrderDetails | null> {
    return readDetails(this.dependencies.pool, orderId);
  }

  async countActiveForCustomer(customerId: string): Promise<number> {
    const result = await this.dependencies.pool.query<OrderRow>(
      `SELECT count(*)::integer AS active_count
       FROM orders
       WHERE customer_id = $1 AND rejected_at IS NULL AND stage <> 'ISSUED'`,
      [customerId],
    );
    const row = result.rows[0];

    if (row === undefined) {
      throw new Error("Missing PostgreSQL active customer order count");
    }

    return readNonNegativeInteger(row, "active_count");
  }

  async listActiveForCustomer(
    customerId: string,
    tracked: readonly string[],
  ): Promise<readonly CustomerOrder[]> {
    const result = await this.dependencies.pool.query<OrderRow>(
      `SELECT ${customerOrderHeaderColumns} FROM orders
       WHERE customer_id = $1 AND (
         (rejected_at IS NULL AND stage <> 'ISSUED') OR id = ANY($2::uuid[])
       )
       ORDER BY created_at DESC, id DESC`,
      [customerId, tracked],
    );

    return readCustomerOrders(this.dependencies.pool, result.rows);
  }

  async listForCustomer(
    customerId: string,
    cursor: CustomerOrdersCursor | null,
  ): Promise<CustomerOrdersPage> {
    const result = await this.dependencies.pool.query<OrderRow>(
      `SELECT id, number, created_at,
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at,
              total, stage, customer_comment, pickup_slot_start, pickup_slot_end, rejected_at, rejection_reason, rejected_by FROM orders
       WHERE customer_id = $1
         AND ($2::timestamptz IS NULL OR (created_at, id) < ($2, $3::uuid))
       ORDER BY created_at DESC, id DESC
       LIMIT 21`,
      [customerId, cursor?.createdAt ?? null, cursor?.id ?? null],
    );
    const rows = result.rows.slice(0, 20);
    const orders = await readCustomerOrders(this.dependencies.pool, rows);
    const last = rows.at(-1);

    return {
      orders,
      nextCursor:
        result.rows.length > rows.length && last !== undefined
          ? {
              createdAt: readString(last, "cursor_created_at"),
              id: readString(last, "id"),
            }
          : null,
    };
  }

  async findDetailsForCustomer(
    customerId: string,
    orderId: string,
  ): Promise<CustomerOrder | null> {
    const result = await this.dependencies.pool.query<OrderRow>(
      `SELECT ${customerOrderHeaderColumns} FROM orders WHERE id = $1 AND customer_id = $2`,
      [orderId, customerId],
    );
    const row = result.rows[0];

    if (row === undefined) {
      return null;
    }

    if (result.rows.length !== 1) {
      throw new Error("Invalid PostgreSQL customer order details row count");
    }

    return readCustomerOrder(this.dependencies.pool, row);
  }

  cancelCustomerOrder(
    command: CancelCustomerOrderCommand,
  ): Promise<CustomerOrder> {
    return this.runOrderTransaction(async (client) => {
      const locked = await client.query<OrderRow>(
        "SELECT stage, rejected_at FROM orders WHERE id = $1 AND customer_id = $2 FOR UPDATE",
        [command.orderId, command.customerId],
      );
      const row = locked.rows[0];

      if (row === undefined) {
        throw new OrderNotFoundError();
      }

      const stage = readOrderStage(row, "stage");

      if (stage !== "CREATED" || row.rejected_at !== null) {
        throw new OrderStageConflictError();
      }

      const updated = await client.query<OrderRow>(
        `UPDATE orders SET rejected_at = $2, rejected_by = $3, rejection_reason = $4
         WHERE id = $1 RETURNING ${customerOrderHeaderColumns}`,
        [
          command.orderId,
          command.occurredAt,
          command.customerId,
          customerOrderCancellationReason,
        ],
      );
      const updatedRow = updated.rows[0];

      if (updatedRow === undefined) {
        throw new Error(
          "PostgreSQL did not persist customer order cancellation",
        );
      }

      const order = await readCustomerOrder(client, updatedRow);

      await auditOrderAction(client, {
        actorId: command.customerId,
        orderId: command.orderId,
        action: "customer_cancel",
        previousStage: stage,
        order,
        requestId: command.requestId,
        occurredAt: command.occurredAt,
      });

      return order;
    });
  }

  applySourceAction(command: SourceOrderCommand): Promise<OrderDetails> {
    return this.runOrderTransaction(async (client) => {
      const locked = await client.query<OrderRow>(
        "SELECT stage, rejected_at FROM orders WHERE id = $1 FOR UPDATE",
        [command.orderId],
      );
      const row = locked.rows[0];

      if (row === undefined) {
        throw new OrderNotFoundError();
      }

      const from = readOrderStage(row, "stage");
      const transitions = sourceOrderTransitions(
        command.action,
        from,
        row.rejected_at !== null,
      );

      if (command.action === "reject") {
        await client.query(
          "UPDATE orders SET rejected_at = $2, rejected_by = $3, rejection_reason = $4 WHERE id = $1",
          [
            command.orderId,
            command.occurredAt,
            command.actorId,
            command.reason,
          ],
        );
      } else {
        for (const transition of transitions) {
          await client.query(
            "INSERT INTO order_events(order_id, actor_id, occurred_at, from_stage, to_stage) VALUES ($1, $2, $3, $4, $5)",
            [
              command.orderId,
              command.actorId,
              command.occurredAt,
              transition.from,
              transition.to,
            ],
          );
        }

        await client.query("UPDATE orders SET stage = 'READY' WHERE id = $1", [
          command.orderId,
        ]);
      }

      const details = await readDetails(client, command.orderId);

      if (details === null) {
        throw new Error("PostgreSQL did not persist source order action");
      }

      await auditOrderAction(client, {
        ...command,
        previousStage: from,
        order: details,
      });

      return details;
    });
  }

  transition(command: TransitionOrderCommand): Promise<OrderDetails> {
    const transition = orderTransitions[command.action];

    return this.runOrderTransaction(async (client) => {
      const updated = await client.query<OrderRow>(
        `UPDATE orders SET stage = $3 WHERE id = $1 AND stage = $2 AND rejected_at IS NULL RETURNING id`,
        [command.orderId, transition.from, transition.to],
      );

      if (updated.rows.length === 0) {
        const exists = await client.query<OrderRow>(
          "SELECT id FROM orders WHERE id = $1",
          [command.orderId],
        );

        throw exists.rows.length === 0
          ? new OrderNotFoundError()
          : new OrderStageConflictError();
      }

      await client.query(
        `INSERT INTO order_events (order_id, actor_id, occurred_at, from_stage, to_stage)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          command.orderId,
          command.actorId,
          command.occurredAt,
          transition.from,
          transition.to,
        ],
      );
      const details = await readDetails(client, command.orderId);

      if (details === null) {
        throw new Error("PostgreSQL did not persist transitioned order");
      }

      return details;
    });
  }

  private async runOrderTransaction<T>(
    applyAction: (client: TransactionClient) => Promise<T>,
  ): Promise<T> {
    const lease = await checkoutPostgresClient(this.dependencies.pool);
    const { client } = lease;
    let discardClient = false;

    try {
      lease.throwIfConnectionFailed();
      await client.query("BEGIN");
      lease.throwIfConnectionFailed();

      const details = await applyAction(client);

      await lease.commit();

      return details;
    } catch (error) {
      if (lease.commitOutcomeUnknown) {
        throw error;
      }

      const connectionFailure = lease.connectionFailure;

      if (connectionFailure !== undefined) {
        if (error === connectionFailure) {
          throw error;
        }

        throw new AggregateError(
          [error, connectionFailure],
          "Order transaction lost its connection",
          { cause: error },
        );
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
}

async function auditOrderAction(
  client: Queryable,
  audit: OrderActionAudit,
): Promise<void> {
  await client.query(
    `INSERT INTO audit_events(actor_id, entity_type, entity_id, action, before_state, after_state, request_id, created_at)
     VALUES ($1, 'order', $2, $3, $4::jsonb, $5::jsonb, $6, $7)`,
    [
      audit.actorId,
      audit.orderId,
      audit.action,
      JSON.stringify({ stage: audit.previousStage, rejection: null }),
      JSON.stringify({
        stage: audit.order.stage,
        rejection: audit.order.rejection,
      }),
      audit.requestId,
      audit.occurredAt,
    ],
  );
}

async function readStaffQueue(
  client: Queryable,
  query: ListOrdersQuery,
): Promise<readonly OrderDetails[]> {
  const result = await client.query<OrderRow>(
    `SELECT ${staffOrderHeaderColumns}
     FROM orders LEFT JOIN users ON users.id = orders.customer_id
     WHERE ($1::order_stage IS NULL OR orders.stage = $1)
       AND ($2::text IS NULL OR orders.number ILIKE '%' || $2 || '%')
       AND ($4::date IS NULL OR (
         orders.created_at >= ($4::date::timestamp AT TIME ZONE 'Europe/Moscow') AND
         orders.created_at < (($4::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow')
       ))
       AND ($3::text IS NULL OR $3 = 'all' OR
         (orders.rejected_at IS NULL AND (
           ($3 = 'new' AND orders.stage = 'CREATED') OR
           ($3 = 'confirmed' AND orders.stage IN ('ACCEPTED', 'PREPARING')) OR
           ($3 = 'ready' AND orders.stage = 'READY')
         )))
     ORDER BY orders.created_at DESC, orders.id ASC`,
    [
      query.stage ?? null,
      query.number ?? null,
      query.view ?? null,
      query.date ?? null,
    ],
  );
  const orders = result.rows.map(toStaffOrderHeader);

  if (orders.length === 0) {
    return [];
  }

  const orderIds = orders.map((order) => order.id);
  const snapshots = await readSnapshotsByOrder(client, orderIds);
  const events = await readEventsByOrder(client, orderIds);

  return orders.map((order) => ({
    ...order,
    snapshot: snapshots.get(order.id) ?? [],
    events: events.get(order.id) ?? [],
  }));
}

async function readDetails(
  client: Queryable,
  orderId: string,
): Promise<OrderDetails | null> {
  const order = await client.query<OrderRow>(
    `SELECT ${staffOrderHeaderColumns}
     FROM orders JOIN users ON users.id = orders.customer_id WHERE orders.id = $1`,
    [orderId],
  );
  const row = order.rows[0];

  if (row === undefined) {
    return null;
  }

  if (order.rows.length !== 1) {
    throw new Error("Invalid PostgreSQL order details row count");
  }

  const [snapshot, events] = await Promise.all([
    readSnapshot(client, orderId),
    readEvents(client, orderId),
  ]);

  return { ...toStaffOrderHeader(row), snapshot, events };
}

async function readCustomerOrder(
  client: Queryable,
  row: OrderRow,
): Promise<CustomerOrder> {
  const id = readString(row, "id");

  return { ...toQueueItem(row), snapshot: await readSnapshot(client, id) };
}

/** История покупателя сохраняет порядок страницы; два запроса загружают неизменяемые снимки только её заказов. */
async function readCustomerOrders(
  client: Queryable,
  rows: readonly OrderRow[],
): Promise<readonly CustomerOrder[]> {
  if (rows.length === 0) {
    return [];
  }

  const orderIds = rows.map((row) => readString(row, "id"));
  const snapshots = await readSnapshotsByOrder(client, orderIds);

  return rows.map((row) => {
    const id = readString(row, "id");

    return { ...toQueueItem(row), snapshot: snapshots.get(id) ?? [] };
  });
}

async function readSnapshotsByOrder(
  client: Queryable,
  orderIds: readonly string[],
): Promise<ReadonlyMap<string, readonly OrderSnapshotItem[]>> {
  const [items, modifiers] = await Promise.all([
    client.query<OrderRow>(
      `SELECT id, order_id, product_id, price_choice_id, product_name, portion_label, quantity, unit_total, line_total
       FROM order_items WHERE order_id = ANY($1::uuid[]) ORDER BY order_id, sort_order`,
      [orderIds],
    ),
    client.query<OrderRow>(
      `SELECT order_item_id, modifier_option_id, modifier_name, price_delta FROM order_item_modifiers
       WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ANY($1::uuid[]))
       ORDER BY order_item_id, sort_order`,
      [orderIds],
    ),
  ]);

  return snapshotsByOrder(items.rows, modifiers.rows);
}

async function readSnapshot(
  client: Queryable,
  orderId: string,
): Promise<readonly OrderSnapshotItem[]> {
  const [items, modifiers] = await Promise.all([
    queryOrderSnapshotItems(client, orderId),
    queryOrderSnapshotModifiers(client, orderId),
  ]);

  return snapshotItems(items.rows, groupOrderSnapshotModifiers(modifiers.rows));
}

function snapshotsByOrder(
  items: readonly OrderRow[],
  modifiers: readonly OrderRow[],
): ReadonlyMap<string, readonly OrderSnapshotItem[]> {
  if (items.length === 0) {
    return new Map();
  }

  const byOrder = new Map<string, OrderRow[]>();

  for (const item of items) {
    const orderId = readString(item, "order_id");
    const values = byOrder.get(orderId) ?? [];

    values.push(item);
    byOrder.set(orderId, values);
  }

  const byItem = groupOrderSnapshotModifiers(modifiers);

  return new Map(
    [...byOrder].map(([orderId, orderItems]) => [
      orderId,
      snapshotItems(orderItems, byItem),
    ]),
  );
}

function snapshotItems(
  items: readonly OrderRow[],
  byItem: ReadonlyMap<string, readonly OrderSnapshotModifier[]>,
): readonly OrderSnapshotItem[] {
  return items.map((row) => ({
    ...parseOrderSnapshotItem(row),
    modifiers: byItem.get(readString(row, "id")) ?? [],
  }));
}

async function readEvents(
  client: Queryable,
  orderId: string,
): Promise<readonly OrderEvent[]> {
  const result = await client.query<OrderRow>(
    `SELECT ${staffOrderEventColumns}
    FROM order_events e
    INNER JOIN users u ON u.id = e.actor_id
    WHERE e.order_id = $1
    ORDER BY ${staffOrderEventSequenceSql}`,
    [orderId],
  );

  return result.rows.map(toStaffOrderEvent);
}

async function readEventsByOrder(
  client: Queryable,
  orderIds: readonly string[],
): Promise<ReadonlyMap<string, readonly OrderEvent[]>> {
  const result = await client.query<OrderRow>(
    `SELECT e.order_id, ${staffOrderEventColumns}
     FROM order_events e
     INNER JOIN users u ON u.id = e.actor_id
     WHERE e.order_id = ANY($1::uuid[])
     ORDER BY e.order_id, ${staffOrderEventSequenceSql}`,
    [orderIds],
  );
  const events = new Map<string, OrderEvent[]>();

  for (const row of result.rows) {
    const orderId = readString(row, "order_id");
    const orderEvents = events.get(orderId) ?? [];

    orderEvents.push(toStaffOrderEvent(row));
    events.set(orderId, orderEvents);
  }

  return events;
}

function toStaffOrderEvent(row: OrderRow): OrderEvent {
  return {
    actorId: readString(row, "actor_id"),
    actorName: readNullableString(row, "actor_name"),
    occurredAt: readDate(row, "occurred_at"),
    from: readOrderStage(row, "from_stage"),
    to: readOrderStage(row, "to_stage"),
  };
}

function toStaffOrderHeader(
  row: OrderRow,
): Omit<OrderDetails, "snapshot" | "events"> {
  const order = toQueueItem(row);

  return {
    ...order,
    pickupMode: readOrderPickupMode(
      row.request_fingerprint,
      order.pickupSlot?.startsAt ?? null,
    ),
    customer: {
      id: readString(row, "customer_id"),
      phoneE164: readString(row, "customer_phone_e164"),
      name: readNullableString(row, "customer_name"),
    },
  };
}

function toQueueItem(row: OrderRow): OrderQueueItem {
  return {
    ...readOrderMetadata(row),
    id: readString(row, "id"),
    number: readString(row, "number"),
    createdAt: readDate(row, "created_at"),
    total: readNonNegativeInteger(row, "total"),
    stage: readOrderStage(row, "stage"),
  };
}

function readDate(row: OrderRow, key: string): Date {
  const value = row[key];

  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw invalidOrderRowField(key);
  }

  return value;
}
