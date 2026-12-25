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
    key: "firstSeconds",
    label: "Ждёт подтверждения\nПосле оформления",
    unit: "сек",
    min: 30,
    max: 600,
  },
  {
    key: "checkMinutes",
    label: "Как можно скорее\nПосле принятия",
    unit: "мин",
    min: 1,
    max: 30,
  },
  {
    key: "pickupMinutes",
    label: "Ко времени\nДо начала выдачи",
    unit: "мин",
    min: 1,
    max: 60,
  },
  {
    key: "repeatSeconds",
    label: "Интервал повтора",
    unit: "сек",
    min: 30,
    max: 3600,
  },
  { key: "maxReminders", label: "Лимит на заказ", unit: "", min: 1, max: 999 },
  {
    key: "criticalNumber",
    label: "Номер напоминания",
    unit: "",
    min: 0,
    max: 999,
  },
] as const;
export const REMINDER_SECTIONS = [
  {
    title: "Первое напоминание",
    mode: false,
    fields: REMINDER_FIELDS.slice(0, 3),
  },
  { title: "Повторы", mode: false, fields: REMINDER_FIELDS.slice(3, 5) },
  {
    title: "Критические напоминания",
    mode: true,
    fields: REMINDER_FIELDS.slice(5),
  },
] as const;
export const CRITICAL_MODES = [
  { value: "from", label: "С номера и далее" },
  { value: "every", label: "Каждое N-е" },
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
