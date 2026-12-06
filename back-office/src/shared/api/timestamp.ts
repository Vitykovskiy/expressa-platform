import { API_TIMESTAMP_PATTERN } from "./timestamp.constants";

export function isApiTimestamp(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !API_TIMESTAMP_PATTERN.test(value) ||
    !Number.isFinite(Date.parse(value))
  ) {
    return false;
  }

  // Date.parse может нормализовать несуществующий день месяца.
  const calendarDay = value.slice(0, 10);
  const midnightUtc = Date.parse(`${calendarDay}T00:00:00.000Z`);

  return (
    Number.isFinite(midnightUtc) &&
    new Date(midnightUtc).toISOString().slice(0, 10) === calendarDay
  );
}
