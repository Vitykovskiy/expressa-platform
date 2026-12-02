export const SETTINGS_ENDPOINT = "/api/v3/backoffice/settings";
export const SETTINGS_TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const SETTINGS_CAPACITY_PATTERN = /^[0-9]+$/;
export const SETTINGS_CAPACITY_MAX = 2147483647;
export const SETTINGS_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
export const SETTINGS_MESSAGES = {
  invalidHours: "Укажите время открытия раньше закрытия.",
  invalidCapacity: "Введите целое число от 1 до 2147483647.",
  rejected:
    "Настройки не сохранены. Проверьте время работы и вместимость слота.",
  saveFailed: "Не удалось сохранить настройки. Попробуйте ещё раз.",
  saved: "Настройки сохранены",
} as const;
