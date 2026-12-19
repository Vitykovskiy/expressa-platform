import {
  DATE_LABEL,
  MONTH_TITLE,
  SHORT_MONTHS,
  WEEKDAYS,
} from "./OrderDatePagination.constants";

// Вход — уже московская календарная дата. Считаем целые дни без сдвига в часовой пояс устройства.
export function moveDay(iso: string, offset: number) {
  const date = new Date(iso);

  date.setUTCDate(date.getUTCDate() + offset);

  return date.toISOString().slice(0, 10);
}

export function monthStart(iso: string, offset = 0) {
  const date = new Date(iso);

  date.setUTCMonth(date.getUTCMonth() + offset, 1);

  return date.toISOString().slice(0, 10);
}

export function monthTitle(iso: string) {
  const title = MONTH_TITLE.format(new Date(iso)).replace(/\s+г\.$/u, "");

  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function describeDay(iso: string) {
  const date = new Date(iso);
  const number = date.getUTCDate();
  const month = SHORT_MONTHS[date.getUTCMonth()];

  return {
    iso,
    number,
    month,
    weekday: WEEKDAYS[(date.getUTCDay() + 6) % 7],
    short: number + " " + month,
    label: DATE_LABEL.format(date),
  };
}

export function dateStrip(selected: string, today: string, wide: boolean) {
  const nearToday = moveDay(selected, 2) >= today;
  const compactSize = nearToday ? 5 : 3;
  const size = wide ? 7 : compactSize;
  const last = moveDay(selected, Math.floor(size / 2));
  const end = last > today ? today : last;

  return Array.from({ length: size }, (_, index) =>
    describeDay(moveDay(end, index - size + 1)),
  );
}

export function calendarDays(first: string) {
  const mondayOffset = (new Date(first).getUTCDay() + 6) % 7;
  const last = moveDay(monthStart(first, 1), -1);
  const length =
    Math.ceil((new Date(last).getUTCDate() + mondayOffset) / 7) * 7;

  return Array.from({ length }, (_, index) =>
    describeDay(moveDay(first, index - mondayOffset)),
  );
}
