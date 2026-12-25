export const SETTINGS_WEEKDAYS = [
  { short: "Пн", full: "Понедельник" },
  { short: "Вт", full: "Вторник" },
  { short: "Ср", full: "Среда" },
  { short: "Чт", full: "Четверг" },
  { short: "Пт", full: "Пятница" },
  { short: "Сб", full: "Суббота" },
  { short: "Вс", full: "Воскресенье" },
] as const;

export const TIME_FIELDS = [
  { key: "opensAt", label: "открытие" },
  { key: "closesAt", label: "закрытие" },
] as const;

export const SETTINGS_ENDPOINT = "/api/v3/backoffice/settings";
export const SETTINGS_TABS = [
  { key: "hours", label: "График работы" },
  { key: "slots", label: "Слоты" },
  { key: "reminders", label: "Уведомления" },
] as const;
export const REMINDER_FIELDS = [
  {
    key: "repeatSeconds",
    label: "До подтверждения",
    interval: "Интервал повтора",
    min: 30,
    max: 3600,
  },
  {
    key: "pickupSeconds",
    label: "Заказ ко времени",
    interval: "До начала выдачи",
    min: 30,
    max: 3600,
  },
] as const;

export const SETTINGS_TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const SETTINGS_CAPACITY_NON_DIGIT = /[^0-9]/;
export const SETTINGS_CAPACITY_MAX = 2147483647;
export const SETTINGS_MESSAGES = {
  invalidTime: "Введите время в формате ЧЧ:ММ.",
  invalidHours: "Укажите время открытия раньше закрытия.",
  invalidCapacity: "Введите целое число от 1 до 2147483647.",
  rejected: "Настройки не сохранены. Проверьте значения полей.",
  saveFailed: "Не удалось сохранить настройки. Попробуйте ещё раз.",
  saved: "Настройки сохранены",
} as const;
