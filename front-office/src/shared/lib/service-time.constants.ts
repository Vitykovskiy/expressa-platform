export const serviceTimeZone = "Europe/Moscow" as const;

export const serviceClockFormat = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: serviceTimeZone,
});

export const serviceCalendarFormat = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: serviceTimeZone,
});
