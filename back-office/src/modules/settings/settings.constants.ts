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
export const REMINDER_FIELDS = [
  { key: "firstSeconds", label: "Первое", unit: "сек", min: 30, max: 600 },
  { key: "secondSeconds", label: "Повторное", unit: "сек", min: 60, max: 900 },
  {
    key: "criticalSeconds",
    label: "Критическое",
    unit: "сек",
    min: 90,
    max: 1800,
  },
  { key: "checkMinutes", label: "Первое", unit: "мин", min: 1, max: 30 },
  {
    key: "criticalMinutes",
    label: "Критическое",
    unit: "мин",
    min: 2,
    max: 60,
  },
  {
    key: "pickupMinutes",
    label: "До начала выдачи",
    unit: "мин",
    min: 1,
    max: 60,
  },
] as const;

export const REMINDER_SECTIONS = [
  {
    title: "Новый заказ",
    fromCreation: true,
    fields: REMINDER_FIELDS.slice(0, 3),
  },
  {
    title: "В порядке очереди",
    fromCreation: true,
    fields: REMINDER_FIELDS.slice(3, 5),
  },
  {
    title: "Ко времени",
    fromCreation: false,
    fields: REMINDER_FIELDS.slice(5),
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
