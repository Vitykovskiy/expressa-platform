import {
  canonicalUtcPattern,
  serviceCalendarFormat,
  serviceClockFormat,
} from "./service-time.constants";

export function isCanonicalUtcTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !canonicalUtcPattern.test(value)) {
    return false;
  }

  const timestamp = Date.parse(value);

  return (
    Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
  );
}

export function getServiceDay(timestamp: number): string {
  const parts = serviceCalendarFormat.formatToParts(timestamp);

  return ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join("-");
}

export function formatServiceTimeRange(
  startsAt: string,
  endsAt: string,
): string {
  const start = serviceClockFormat.format(Date.parse(startsAt));
  const end = serviceClockFormat.format(Date.parse(endsAt));

  return `${start}–${end}`;
}
