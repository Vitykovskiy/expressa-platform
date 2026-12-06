import { acceptsNewOrdersSettingKey } from "../../catalog/domain/catalog.constants";
import { selectOperatingSettings } from "../../service-settings/adapters/postgres-operating-settings.repository";
import {
  pickupSlotDurationMilliseconds,
  pickupSlotMinutes,
} from "../../service-settings/domain/operating-settings.constants";
import type { CustomerPickupSlots } from "../application/pickup-slots.types";
import type { TransactionClient } from "./postgres-order-unit-of-work.types";
import type { OrderRow } from "./order-row.types";

export async function readPickupAvailability(
  client: TransactionClient,
): Promise<CustomerPickupSlots> {
  const bounds = await readPickupBounds(client, "read");
  const intake = await client.query<OrderRow>(
    "SELECT value FROM service_settings WHERE key = $1",
    [acceptsNewOrdersSettingKey],
  );

  if (intake.rows.length !== 1 || typeof intake.rows[0]?.value !== "boolean") {
    throw new Error("Invalid PostgreSQL intake setting");
  }

  return {
    serviceDay: bounds.serviceDay,
    timeZone: bounds.timeZone,
    slotMinutes: pickupSlotMinutes,
    acceptsNewOrders: intake.rows[0].value,
    slots: await readSlotsWithAvailability(client, bounds),
  };
}

/** Вызывающий владеет транзакцией; при бронировании настройки блокируются перед чтением текущего времени. */
export async function readPickupCandidatesForAllocation(
  client: TransactionClient,
): Promise<Pick<CustomerPickupSlots, "serviceDay" | "slots">> {
  // Приём проверен перед блокировкой настроек. Здесь проверяется вместимость.
  const bounds = await readPickupBounds(client, "for-update");

  return {
    serviceDay: bounds.serviceDay,
    slots: await readSlotsWithAvailability(client, bounds),
  };
}

async function readPickupBounds(
  client: TransactionClient,
  settingsMode: "read" | "for-update",
) {
  const operating = await selectOperatingSettings(client, settingsMode);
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
      pickupSlotDurationMilliseconds / 1000,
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

  return {
    serviceDay,
    timeZone: operating.timeZone,
    earliest,
    closesAt,
    slotCapacity: operating.slotCapacity,
  };
}

async function readSlotsWithAvailability(
  client: TransactionClient,
  {
    earliest,
    closesAt,
    slotCapacity,
  }: { earliest: Date; closesAt: Date; slotCapacity: number },
): Promise<CustomerPickupSlots["slots"]> {
  const candidates = await client.query<OrderRow>(
    `SELECT candidate AS starts_at,
       (SELECT count(*) FROM orders WHERE rejected_at IS NULL AND stage <> 'ISSUED' AND pickup_slot_start = candidate) < $3 AS available
     FROM generate_series($1::timestamptz, $2::timestamptz - $4::interval, $4::interval) AS candidate
     ORDER BY candidate`,
    [earliest, closesAt, slotCapacity, `${pickupSlotMinutes} minutes`],
  );

  return candidates.rows.map((row) => {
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
      endsAt: new Date(startsAt.getTime() + pickupSlotDurationMilliseconds),
      available: row.available,
    };
  });
}
