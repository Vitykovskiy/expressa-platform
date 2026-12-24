import type { Pool } from "pg";
import { readOrderPickupMode } from "../../orders/domain/order-fingerprint";
import { serviceTimeZone } from "../../service-settings/domain/operating-settings.constants";
import { isOrderReminderSettings } from "../../service-settings/domain/order-reminders";
import type { ReminderRepository } from "../application/order-reminders.types";
import { reminderGapMs } from "../domain/order-reminders.constants";
import type {
  DueReminder,
  ReminderSource,
} from "../domain/order-reminders.types";
import type { DatabaseRow } from "./postgres-push-subscription.repository.types";

export class PostgresOrderRemindersRepository implements ReminderRepository {
  constructor(private readonly pool: Pool) {}

  async active(): Promise<ReminderSource[]> {
    // Вчерашние заказы сохраняются на границе смены до последнего возможного срока и окончания TTL.
    const { rows } = await this.pool.query<DatabaseRow>(
      `SELECT o.id, o.number, o.stage, o.created_at, o.request_fingerprint, o.pickup_slot_start,
              now() AS server_now, s.order_reminders,
              (SELECT min(e.occurred_at) FROM order_events e
                WHERE e.order_id = o.id AND e.to_stage = 'ACCEPTED') AS accepted_at,
              ARRAY(SELECT kind FROM order_reminder_events WHERE order_id = o.id) AS fired
         FROM orders o CROSS JOIN service_operating_settings s
        WHERE s.id = 1 AND o.rejected_at IS NULL AND o.stage IN ('CREATED', 'ACCEPTED', 'PREPARING')
          AND (o.order_day = (now() AT TIME ZONE $1)::date
               OR o.created_at >= now() - interval '65 minutes'
               OR o.pickup_slot_end >= now())
        ORDER BY o.created_at, o.id`,
      [serviceTimeZone],
    );

    return rows.map(readSource);
  }

  async enqueue(reminders: readonly DueReminder[]): Promise<void> {
    // Стадию проверяем под блокировкой заказа. Маркер и все задания фиксируются одним запросом.
    await this.pool.query(
      `WITH pending AS MATERIALIZED (
         SELECT o.id, o.stage, r.kind, r."expiresAt" AS expires_at
           FROM jsonb_to_recordset($1::jsonb) r(id uuid, stage text, kind text, "expiresAt" timestamptz)
           JOIN orders o ON o.id = r.id AND o.stage::text = r.stage
          WHERE o.rejected_at IS NULL AND r."expiresAt" > now()
          ORDER BY o.id FOR UPDATE OF o SKIP LOCKED
       ), fired AS (
         INSERT INTO order_reminder_events (order_id, kind)
         SELECT p.id, p.kind FROM pending p
          WHERE NOT EXISTS (
            SELECT FROM order_reminder_events prev WHERE prev.order_id = p.id
              AND prev.fired_at > now() - $2 * interval '1 millisecond'
          )
         ON CONFLICT DO NOTHING RETURNING order_id, kind
       )
       INSERT INTO order_push_queue (order_id, subscription_id, subscription_version, stage, reminder_kind, expires_at)
       SELECT p.id, s.id, s.association_version, p.stage::text, p.kind, p.expires_at
         FROM pending p JOIN fired f ON p.id = f.order_id AND p.kind = f.kind
         CROSS JOIN push_subscriptions s
         JOIN users u ON u.id = s.user_id AND u.blocked_at IS NULL
         JOIN employees e ON e.user_id = u.id AND e.access_disabled_at IS NULL
        WHERE s.context = 'staff'
       ON CONFLICT (order_id, subscription_id, stage) DO UPDATE
         SET id = gen_random_uuid(), subscription_version = excluded.subscription_version,
             reminder_kind = excluded.reminder_kind, expires_at = excluded.expires_at,
             attempts = 0, failed_at = NULL, created_at = now(), next_attempt_at = now()`,
      [JSON.stringify(reminders), reminderGapMs],
    );
  }
}

function readSource(row: DatabaseRow): ReminderSource {
  const {
    stage,
    pickup_slot_start: pickup,
    accepted_at: accepted,
    fired,
  } = row;

  if (
    typeof row.id !== "string" ||
    typeof row.number !== "string" ||
    !(row.created_at instanceof Date) ||
    !(row.server_now instanceof Date) ||
    (accepted !== null && !(accepted instanceof Date)) ||
    (pickup !== null && !(pickup instanceof Date)) ||
    (stage !== "CREATED" && stage !== "ACCEPTED" && stage !== "PREPARING") ||
    !isOrderReminderSettings(row.order_reminders) ||
    !Array.isArray(fired) ||
    !fired.every((kind: unknown): kind is string => typeof kind === "string")
  ) {
    throw new Error("Invalid reminder source");
  }

  return {
    id: row.id,
    number: row.number,
    stage,
    createdAt: row.created_at.getTime(),
    acceptedAt: accepted?.getTime() ?? null,
    pickupMode: readOrderPickupMode(row.request_fingerprint, pickup),
    pickupAt: pickup?.getTime() ?? null,
    now: row.server_now.getTime(),
    settings: row.order_reminders,
    fired,
  };
}
