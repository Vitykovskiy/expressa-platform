import type { Pool } from "pg";
import { readOrderPickupMode } from "../../orders/domain/order-fingerprint";
import { serviceTimeZone } from "../../service-settings/domain/operating-settings.constants";
import {
  isOrderReminderSettings,
  resolveReminderSettings,
} from "../../service-settings/domain/order-reminders";
import type { ReminderRepository } from "../application/order-reminders.types";
import {
  reminderGapMs,
  reminderKinds,
} from "../domain/order-reminders.constants";
import type {
  DueReminder,
  ReminderSource,
} from "../domain/order-reminders.types";
import type { DatabaseRow } from "./postgres-push-subscription.repository.types";

export class PostgresOrderRemindersRepository implements ReminderRepository {
  constructor(private readonly pool: Pool) {}

  async active(): Promise<ReminderSource[]> {
    // На границе смены сохраняем недавние заказы и ещё открытые окна выдачи.
    const { rows } = await this.pool.query<DatabaseRow>(
      `SELECT o.id, o.number, o.stage, o.created_at, o.request_fingerprint, o.pickup_slot_start,
              now() AS server_now, s.order_reminders,
              (SELECT min(e.occurred_at) FROM order_events e
                WHERE e.order_id = o.id AND e.to_stage = 'ACCEPTED') AS accepted_at,
              COALESCE(events.reminder_count, 0) AS reminder_count, events.fired_at AS last_fired_at, events.kind AS last_kind
         FROM orders o CROSS JOIN service_operating_settings s
         LEFT JOIN LATERAL (
           SELECT (count(*) OVER ())::integer AS reminder_count, kind, fired_at
             FROM order_reminder_events WHERE order_id = o.id
            ORDER BY fired_at DESC, reminder_number DESC LIMIT 1
         ) events ON true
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
         SELECT o.id, o.stage, r.kind, r."reminderNumber" AS reminder_number, r."expiresAt" AS expires_at
           FROM jsonb_to_recordset($1::jsonb) r(id uuid, stage text, kind text, settings jsonb, "reminderNumber" integer, "expiresAt" timestamptz)
           JOIN orders o ON o.id = r.id AND o.stage::text = r.stage
           JOIN service_operating_settings cfg ON cfg.id = 1 AND cfg.order_reminders <@ r.settings
          WHERE o.rejected_at IS NULL AND r."expiresAt" > now()
          ORDER BY o.id FOR UPDATE OF o SKIP LOCKED
       ), fired AS (
         INSERT INTO order_reminder_events (order_id, kind, reminder_number)
         SELECT p.id, p.kind, p.reminder_number FROM pending p
          WHERE NOT EXISTS (
            SELECT FROM order_reminder_events prev WHERE prev.order_id = p.id
              AND prev.fired_at > now() - $2 * interval '1 millisecond'
          )
         ON CONFLICT DO NOTHING RETURNING order_id, kind, reminder_number
       )
       INSERT INTO order_push_queue (order_id, subscription_id, subscription_version, stage, reminder_kind, reminder_number, expires_at)
       SELECT p.id, s.id, s.association_version, p.stage::text, p.kind, f.reminder_number, p.expires_at
         FROM pending p JOIN fired f ON p.id = f.order_id AND p.kind = f.kind
         CROSS JOIN push_subscriptions s
         JOIN users u ON u.id = s.user_id AND u.blocked_at IS NULL
         JOIN employees e ON e.user_id = u.id AND e.access_disabled_at IS NULL
        WHERE s.context = 'staff'
       ON CONFLICT (order_id, subscription_id, stage) DO UPDATE
         SET id = gen_random_uuid(), subscription_version = excluded.subscription_version,
             reminder_kind = excluded.reminder_kind, reminder_number = excluded.reminder_number, expires_at = excluded.expires_at,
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
    reminder_count: reminderCount,
    last_fired_at: lastFired,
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
    typeof reminderCount !== "number" ||
    (lastFired !== null && !(lastFired instanceof Date))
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
    settings: resolveReminderSettings(row.order_reminders),
    reminderCount,
    lastFiredAt: lastFired?.getTime() ?? null,
    lastKind: reminderKinds.find((kind) => kind === row.last_kind) ?? null,
  };
}
