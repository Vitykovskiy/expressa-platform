import { readOperatingSettings } from "../../service-settings/adapters/operating-settings-row";
import { operatingSettingsProjection } from "../../service-settings/adapters/postgres-operating-settings.repository.constants";
import { acceptsNewOrdersSettingKey } from "../../catalog/domain/catalog.constants";
import type { CustomerPickupSlots } from "../application/pickup-slots.types";
import { pickupSlotMilliseconds } from "../domain/order-metadata.constants";
import type { TransactionClient } from "./postgres-order-unit-of-work.types";
import type { OrderRow } from "./order-row.types";

/** Вызывающий владеет транзакцией; при бронировании настройки блокируются перед чтением текущего времени. */
export async function readPickupCandidates(
  client: TransactionClient,
  options: { lockSettings: boolean },
): Promise<CustomerPickupSlots> {
  const settings = await client.query<OrderRow>(
    `SELECT ${operatingSettingsProjection} FROM service_operating_settings WHERE id = 1${options.lockSettings ? " FOR UPDATE" : ""}`,
  );
  const operating = readOperatingSettings(settings.rows);
  const boundaries = await client.query<OrderRow>(
    `WITH clock AS (
       SELECT clock_timestamp() AS now
     ), business_day AS (
       SELECT now, (now AT TIME ZONE $1)::date AS service_day FROM clock
     ), business_hours AS (
       SELECT now, service_day,
              $2::jsonb -> (extract(isodow FROM service_day)::integer - 1) AS day_hours
       FROM business_day
     ), bounds AS (
       SELECT now, service_day,
              (service_day + (day_hours->>'opensAt')::time) AT TIME ZONE $1 AS opens_at,
              (service_day + (day_hours->>'closesAt')::time) AT TIME ZONE $1 AS closes_at
       FROM business_hours
     )
     SELECT to_char(service_day, 'YYYY-MM-DD') AS service_day, closes_at,
            GREATEST(opens_at,
              to_timestamp(ceil(extract(epoch FROM now) / $3::integer) * $3::integer)
            ) AS earliest
     FROM bounds`,
    [
      operating.timeZone,
      JSON.stringify(operating.weeklyHours),
      pickupSlotMilliseconds / 1000,
    ],
  );
  const {
    service_day: serviceDay,
    earliest,
    closes_at: closesAt,
  } = boundaries.rows[0] ?? {};

  if (
    boundaries.rows.length !== 1 ||
    typeof serviceDay !== "string" ||
    !(earliest instanceof Date) ||
    Number.isNaN(earliest.getTime()) ||
    !(closesAt instanceof Date) ||
    Number.isNaN(closesAt.getTime())
  ) {
    throw new Error("Invalid PostgreSQL pickup bounds");
  }

  const intake = await client.query<OrderRow>(
    "SELECT value FROM service_settings WHERE key = $1",
    [acceptsNewOrdersSettingKey],
  );

  if (intake.rows.length !== 1 || typeof intake.rows[0]?.value !== "boolean") {
    throw new Error("Invalid PostgreSQL intake setting");
  }

  const candidates = await client.query<OrderRow>(
    `SELECT candidate AS starts_at,
       (SELECT count(*) FROM orders WHERE rejected_at IS NULL AND stage <> 'ISSUED' AND pickup_slot_start = candidate) < $3 AS available
     FROM generate_series($1::timestamptz, $2::timestamptz - interval '10 minutes', interval '10 minutes') AS candidate
     ORDER BY candidate`,
    [earliest, closesAt, operating.slotCapacity],
  );

  return {
    serviceDay,
    timeZone: operating.timeZone,
    slotMinutes: 10,
    acceptsNewOrders: intake.rows[0].value,
    slots: candidates.rows.map((row) => {
      const startsAt = row.starts_at;

      if (
        !(startsAt instanceof Date) ||
        Number.isNaN(startsAt.getTime()) ||
        typeof row.available !== "boolean"
      ) {
        throw new Error("Invalid PostgreSQL pickup candidate");
      }

      return {
        startsAt,
        endsAt: new Date(startsAt.getTime() + pickupSlotMilliseconds),
        available: row.available,
      };
    }),
  };
}
