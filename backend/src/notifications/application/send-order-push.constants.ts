export const retryDelaysSeconds = [5, 15, 30, 60] as const;
export const pickupTime = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});
