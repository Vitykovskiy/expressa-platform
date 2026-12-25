import { isDeepStrictEqual } from "node:util";
import type {
  OperatingSettingsRepository,
  SaveOperatingSettingsCommand,
} from "../application/operating-settings.types";
import type { OperatingSettings } from "../domain/operating-settings.types";
import { mergeReminderSettings } from "../domain/order-reminders";
import { readOperatingSettings } from "./operating-settings-row";
import type {
  OperatingSettingsDatabaseRow,
  OperatingSettingsPool,
} from "./postgres-operating-settings.repository.types";
import {
  operatingSettingsAuditId,
  operatingSettingsProjection,
} from "./postgres-operating-settings.repository.constants";

export class PostgresOperatingSettingsRepository implements OperatingSettingsRepository {
  constructor(private readonly getPool: () => OperatingSettingsPool) {}

  async get(): Promise<OperatingSettings> {
    return await selectOperatingSettings(this.getPool(), "read");
  }

  async save(
    command: SaveOperatingSettingsCommand,
  ): Promise<OperatingSettings> {
    const client = await this.getPool().connect();
    let destroyClient: true | undefined;

    try {
      await client.query("BEGIN");
      const before = await selectOperatingSettings(client, "for-update");
      const { weeklyHours, slotCapacity } = command.settings;
      const weeklyHoursUnchanged = before.weeklyHours.every((day, index) => {
        const next = weeklyHours[index];

        return (
          next !== undefined &&
          day.opensAt === next.opensAt &&
          day.closesAt === next.closesAt
        );
      });

      const orderReminders = mergeReminderSettings(
        before.orderReminders,
        command.settings.orderReminders,
      );

      if (
        weeklyHoursUnchanged &&
        before.slotCapacity === slotCapacity &&
        isDeepStrictEqual(orderReminders, before.orderReminders)
      ) {
        await client.query("COMMIT");

        return before;
      }

      const updated = await client.query<OperatingSettingsDatabaseRow>(
        `UPDATE service_operating_settings SET weekly_hours = $1::jsonb, slot_capacity = $2, updated_at = $3, updated_by = $4, order_reminders = $5::jsonb WHERE id = 1 RETURNING ${operatingSettingsProjection}`,
        [
          JSON.stringify(weeklyHours),
          slotCapacity,
          command.occurredAt,
          command.actorId,
          JSON.stringify(orderReminders),
        ],
      );
      const after = readOperatingSettings(updated.rows);

      await client.query(
        `INSERT INTO audit_events(actor_id, entity_type, entity_id, action, before_state, after_state, request_id, created_at) VALUES ($1, 'service_operating_settings', $2, 'update', $3::jsonb, $4::jsonb, $5, $6)`,
        [
          command.actorId,
          operatingSettingsAuditId,
          JSON.stringify(before),
          JSON.stringify(after),
          command.requestId,
          command.occurredAt,
        ],
      );
      await client.query("COMMIT");

      return after;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        destroyClient = true;
        throw new AggregateError(
          [error, rollbackError],
          "Operating settings transaction rollback failed",
          { cause: error },
        );
      }

      throw error;
    } finally {
      client.release(destroyClient);
    }
  }
}

/** Режим for-update требует открытой транзакции вызывающей стороны. */
export async function selectOperatingSettings(
  executor: Pick<OperatingSettingsPool, "query">,
  mode: "read" | "for-update",
): Promise<OperatingSettings> {
  const lock = mode === "for-update" ? " FOR UPDATE" : "";
  const result = await executor.query<OperatingSettingsDatabaseRow>(
    `SELECT ${operatingSettingsProjection} FROM service_operating_settings WHERE id = 1${lock}`,
  );

  return readOperatingSettings(result.rows);
}
