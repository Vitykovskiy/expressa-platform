import type { PushPorts } from "./postgres-push-subscription.repository.types";
import { readAuthContext } from "../../auth/adapters/account-membership";
import type {
  PushSubscription,
  PushJob,
  OrderPush,
  PushSubscriptionCommand,
} from "../application/push-notifications.types";
import type {
  PushAssociationActor,
  PushAssociationTransaction,
} from "../application/push-association.types";
import {
  requirePushAssociationActor,
  PushAssociationUnauthorizedError,
  PushAssociationAccessDeniedError,
  PushAssociationConflictError,
} from "../application/manage-push-subscription.use-case";
import type {
  DatabaseRow,
  PostgresPushSubscriptionRepositoryDependencies,
  PushQueryable,
} from "./postgres-push-subscription.repository.types";
import type { PoolClient } from "pg";
import { pushSubscriptionProjection } from "./postgres-push-subscription.repository.constants";
import { staffUsersMembershipLock } from "../../staff-users/adapters/staff-users-lock.constants";
import { checkoutPostgresClient } from "../../platform/database/postgres-client-lease";
import { readOrderPickupMode } from "../../orders/domain/order-fingerprint";
import { reminderKinds } from "../domain/order-reminders.constants";

export class PostgresPushSubscriptionRepository implements PushPorts {
  constructor(
    private readonly dependencies: PostgresPushSubscriptionRepositoryDependencies,
  ) {}

  async run<Result>(
    actor: PushAssociationActor,
    endpoint: string,
    operation: (repository: PushAssociationTransaction) => Promise<Result>,
  ): Promise<Result> {
    requirePushAssociationActor(actor, actor.userId);
    const lease = await checkoutPostgresClient(this.dependencies.pool);
    const { client } = lease;
    // Пока BEGIN не подтверждён, неизвестно, началась ли транзакция.
    let discardClient = true;

    try {
      lease.throwIfConnectionFailed();
      await client.query("BEGIN");
      discardClient = false;
      lease.throwIfConnectionFailed();

      await this.lockAndAuthorizeAssociation(client, actor, endpoint);
      const result = await operation(
        new PostgresPushAssociationTransaction(client, actor),
      );

      await lease.commit();

      return result;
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
          "Push association transaction lost its connection",
          { cause: error },
        );
      }

      if (discardClient) {
        throw error;
      }

      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        discardClient = true;
        throw new AggregateError(
          [error, rollbackError],
          "Push association transaction rollback failed",
          { cause: error },
        );
      }

      throw error;
    } finally {
      lease.release(discardClient);
    }
  }

  async deleteSnapshot(subscription: PushSubscription): Promise<void> {
    await deleteSnapshot(this.dependencies.pool, subscription);
  }

  async claimDue(orderId?: string): Promise<readonly PushJob[]> {
    // HTTP выполняется без удержания транзакции. После перезапуска аренда истекает сама.
    const result = await this.dependencies.pool.query<DatabaseRow>(
      `WITH batches AS (
        SELECT subscription_id, reminder_kind, CASE WHEN reminder_kind IS NULL THEN id END AS single_id
          FROM order_push_queue
         WHERE failed_at IS NULL AND next_attempt_at <= now()
           AND ($1::uuid IS NULL OR order_id = $1)
         GROUP BY subscription_id, reminder_kind, single_id
         ORDER BY min(next_attempt_at), subscription_id, single_id LIMIT 16
      ), due AS (
        SELECT q.id FROM order_push_queue q JOIN batches b
          ON q.subscription_id = b.subscription_id AND (q.id = b.single_id OR q.reminder_kind = b.reminder_kind)
        WHERE q.failed_at IS NULL AND q.next_attempt_at <= now()
          AND ($1::uuid IS NULL OR q.order_id = $1)
        ORDER BY q.next_attempt_at, q.id FOR UPDATE OF q SKIP LOCKED
      ), claimed AS (
        UPDATE order_push_queue q SET attempts = attempts + 1, next_attempt_at = now() + interval '30 seconds'
        FROM due WHERE q.id = due.id RETURNING q.*
      )
      SELECT q.id AS job_id, q.attempts, q.order_id, q.stage, o.number, o.customer_id, o.rejection_reason,
             q.reminder_kind, q.expires_at, o.pickup_slot_start, o.request_fingerprint,
             floor(extract(epoch FROM (now() - o.created_at)) / 60)::int AS wait_minutes,
             ${pushSubscriptionProjection},
             q.subscription_version = push_subscriptions.association_version AND
             q.created_at > now() - interval '5 minutes' AND
             (q.expires_at IS NULL OR q.expires_at > now()) AND
             q.stage = CASE WHEN o.rejected_at IS NULL THEN o.stage::text ELSE 'REJECTED' END AND
             CASE WHEN q.stage = 'CREATED' OR q.reminder_kind IS NOT NULL THEN
               push_subscriptions.context = 'staff' AND users.blocked_at IS NULL AND
               EXISTS (SELECT FROM employees e WHERE e.user_id = users.id AND e.access_disabled_at IS NULL)
             ELSE push_subscriptions.context = 'customer' AND users.id = o.customer_id END AS eligible
      FROM claimed q
      JOIN orders o ON o.id = q.order_id
      JOIN push_subscriptions ON push_subscriptions.id = q.subscription_id
      JOIN users ON users.id = push_subscriptions.user_id`,
      [orderId ?? null],
    );

    return result.rows.map(toPushJob);
  }

  async finish(job: PushJob): Promise<void> {
    await this.dependencies.pool.query(
      "DELETE FROM order_push_queue WHERE id = $1 AND attempts = $2",
      [job.id, job.attempt],
    );
  }

  async fail(job: PushJob, retrySeconds?: number): Promise<void> {
    await this.dependencies.pool.query(
      `UPDATE order_push_queue
       SET failed_at = CASE WHEN $3::integer IS NULL THEN now() END,
           next_attempt_at = now() + make_interval(secs => COALESCE($3, 0))
       WHERE id = $1 AND attempts = $2`,
      [job.id, job.attempt, retrySeconds ?? null],
    );
  }

  private async lockAndAuthorizeAssociation(
    client: PoolClient,
    actor: PushAssociationActor,
    endpoint: string,
  ): Promise<void> {
    // Общая блокировка участий предшествует блокировке учётных записей, как при смене роли или блокировке пользователя.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [staffUsersMembershipLock],
    );
    const original = await client.query<DatabaseRow>(
      "SELECT user_id FROM push_subscriptions WHERE endpoint = $1",
      [endpoint],
    );
    const ownerId =
      original.rows[0] === undefined
        ? null
        : required(original.rows[0], "user_id");
    const userIds =
      ownerId === null || ownerId === actor.userId
        ? [actor.userId]
        : [actor.userId, ownerId].sort();
    const accounts = await client.query<DatabaseRow>(
      "SELECT id, (blocked_at IS NOT NULL) AS blocked FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE",
      [userIds],
    );
    const account = accounts.rows.find((row) => row.id === actor.userId);

    if (account === undefined) {
      throw new PushAssociationUnauthorizedError();
    }

    if (typeof account.blocked !== "boolean") {
      throw new Error("Invalid push account block metadata");
    }

    if (actor.context === "staff" && account.blocked) {
      throw new PushAssociationUnauthorizedError();
    }

    const memberships = await client.query<DatabaseRow>(
      "SELECT user_id, access_disabled_at FROM employees WHERE user_id = ANY($1::uuid[]) ORDER BY user_id FOR UPDATE",
      [userIds],
    );
    const employee = memberships.rows.find(
      (row) => row.user_id === actor.userId,
    );

    await this.lockAndAuthorizeSession(client, actor);
    if (
      actor.context === "staff" &&
      (employee === undefined || employee.access_disabled_at !== null)
    ) {
      throw new PushAssociationAccessDeniedError();
    }

    const locked = await client.query<DatabaseRow>(
      "SELECT user_id FROM push_subscriptions WHERE endpoint = $1 FOR UPDATE",
      [endpoint],
    );
    const lockedOwnerId =
      locked.rows[0] === undefined ? null : required(locked.rows[0], "user_id");

    if (lockedOwnerId !== null && lockedOwnerId !== ownerId) {
      throw new PushAssociationConflictError();
    }
  }

  private async lockAndAuthorizeSession(
    client: PoolClient,
    actor: PushAssociationActor,
  ): Promise<void> {
    const sessions = await client.query<DatabaseRow>(
      "SELECT id, user_id, context, revoked_at, expires_at FROM sessions WHERE id = $1 FOR UPDATE",
      [actor.sessionId],
    );
    const session = sessions.rows[0];

    if (
      session === undefined ||
      session.user_id !== actor.userId ||
      session.context !== actor.context ||
      session.revoked_at !== null
    ) {
      throw new PushAssociationUnauthorizedError();
    }

    const clock = await client.query<DatabaseRow>(
      "SELECT clock_timestamp() AS now",
    );
    const now = clock.rows[0]?.now;

    if (
      !(now instanceof Date) ||
      Number.isNaN(now.getTime()) ||
      !(session.expires_at instanceof Date) ||
      Number.isNaN(session.expires_at.getTime())
    ) {
      throw new Error("Invalid push authorization timestamps");
    }

    if (session.expires_at <= now) {
      throw new PushAssociationUnauthorizedError();
    }
  }
}

class PostgresPushAssociationTransaction implements PushAssociationTransaction {
  constructor(
    private readonly client: PoolClient,
    private readonly actor: PushAssociationActor,
  ) {}
  async findByEndpoint(endpoint: string): Promise<PushSubscription | null> {
    const result = await this.client.query<DatabaseRow>(
      `SELECT ${pushSubscriptionProjection} FROM push_subscriptions JOIN users ON users.id = push_subscriptions.user_id WHERE endpoint = $1`,
      [endpoint],
    );

    return result.rows[0] === undefined ? null : toSubscription(result.rows[0]);
  }

  async createAssociation(
    command: PushSubscriptionCommand,
  ): Promise<string | null> {
    if (command.userId !== this.actor.userId) {
      throw new PushAssociationUnauthorizedError();
    }

    const result = await this.client.query<DatabaseRow>(
      `INSERT INTO push_subscriptions(user_id, endpoint, p256dh, auth, context) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (endpoint) DO NOTHING RETURNING association_version`,
      [
        command.userId,
        command.endpoint,
        command.p256dh,
        command.auth,
        this.actor.context,
      ],
    );

    return result.rows[0] === undefined
      ? null
      : required(result.rows[0], "association_version");
  }

  async transferAssociation(
    subscription: PushSubscription,
    userId: string,
    expectedVersion: string,
  ): Promise<string | null> {
    if (userId !== this.actor.userId) {
      throw new PushAssociationUnauthorizedError();
    }

    if (
      subscription.context !== this.actor.context ||
      this.actor.context !== "customer"
    ) {
      throw new PushAssociationConflictError();
    }

    const result = await this.client.query<DatabaseRow>(
      `UPDATE push_subscriptions SET user_id = $1, association_version = gen_random_uuid(), updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND user_id = $3 AND association_version = $4
         AND context = 'customer'
       RETURNING association_version`,
      [userId, subscription.id, subscription.userId, expectedVersion],
    );

    return result.rows[0] === undefined
      ? null
      : required(result.rows[0], "association_version");
  }
  deleteAssociation(subscription: PushSubscription): Promise<boolean> {
    if (
      subscription.userId !== this.actor.userId ||
      subscription.context !== this.actor.context
    ) {
      throw new PushAssociationConflictError();
    }

    return deleteSnapshot(this.client, subscription);
  }
}

async function deleteSnapshot(
  client: PushQueryable,
  subscription: PushSubscription,
): Promise<boolean> {
  const result = await client.query(
    "DELETE FROM push_subscriptions WHERE id = $1 AND user_id = $2 AND association_version = $3 AND context = $4",
    [
      subscription.id,
      subscription.userId,
      subscription.associationVersion,
      subscription.context,
    ],
  );

  return result.rowCount === 1;
}

function toPushJob(row: DatabaseRow): PushJob {
  if (typeof row.attempts !== "number") {
    throw new Error("Invalid push attempt number");
  }

  const job = { id: required(row, "job_id"), attempt: row.attempts };

  if (row.eligible !== true) {
    return { ...job, delivery: null };
  }

  const stage = row.stage;
  const reminder = reminderKinds.find((kind) => kind === row.reminder_kind);
  const staff = stage === "CREATED" || reminder !== undefined;
  const pickup = row.pickup_slot_start;

  if (
    stage !== "CREATED" &&
    stage !== "ACCEPTED" &&
    stage !== "PREPARING" &&
    stage !== "READY" &&
    stage !== "ISSUED" &&
    stage !== "REJECTED"
  ) {
    throw new Error("Invalid push order stage");
  }

  const order: OrderPush = {
    stage,
    recipient: staff ? "staff" : "customer",
    ...(reminder ? { reminder } : {}),
    ...(row.expires_at instanceof Date ? { expiresAt: row.expires_at } : {}),
    ...(typeof row.wait_minutes === "number"
      ? { waitMinutes: row.wait_minutes }
      : {}),
    ...(staff &&
    pickup instanceof Date &&
    readOrderPickupMode(row.request_fingerprint, pickup) === "scheduled"
      ? { pickupAt: pickup }
      : {}),
    orderId: required(row, "order_id"),
    customerId: required(row, "customer_id"),
    number: required(row, "number"),
    ...(stage === "REJECTED"
      ? { rejectionReason: required(row, "rejection_reason") }
      : {}),
  };

  return { ...job, delivery: { order, subscription: toSubscription(row) } };
}

function toSubscription(row: DatabaseRow): PushSubscription {
  return {
    id: required(row, "id"),
    userId: required(row, "user_id"),
    endpoint: required(row, "endpoint"),
    p256dh: required(row, "p256dh"),
    auth: required(row, "auth"),
    associationVersion: required(row, "association_version"),
    context: readAuthContext(row.context),
  };
}

function required(row: DatabaseRow, field: string): string {
  const value = row[field];

  if (typeof value !== "string" || value === "") {
    throw new Error(`Invalid PostgreSQL push subscription field: ${field}`);
  }

  return value;
}
