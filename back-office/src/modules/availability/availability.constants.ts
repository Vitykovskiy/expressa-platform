export const AVAILABILITY_ENDPOINT = "/api/v2/backoffice/availability";
export const AVAILABILITY_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const AVAILABILITY_MESSAGES = {
  saveFailed: "Не удалось сохранить изменение. Попробуйте ещё раз.",
  saved: "Изменение сохранено.",
} as const;

export const INTAKE_ENDPOINT = "/api/v2/backoffice/service/intake";
export const PRICE_CHOICE_AVAILABILITY_ENDPOINT =
  "/api/v3/backoffice/availability/price-choice";
