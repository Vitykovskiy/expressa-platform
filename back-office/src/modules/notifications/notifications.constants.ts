export const PUSH_ENDPOINT = "/api/v2/push";
export const PUSH_WORKER_PATH = "/service-worker.js";
export const PUSH_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export const PUSH_MESSAGES = {
  changeUnconfirmed: "Не удалось подтвердить изменение уведомлений.",
  inspectionFailed: "Не удалось обновить состояние уведомлений.",
  unsupported: "Этот браузер не поддерживает уведомления.",
  denied: "Разрешите уведомления в настройках устройства или браузера.",
  otherAccount: "На этом устройстве уведомления включены для другого аккаунта.",
  changed: {
    enable: "Уведомления включены.",
    disable: "Уведомления выключены.",
  },
  failed: {
    enable: "Не удалось включить уведомления. Попробуйте ещё раз.",
    disable: "Не удалось выключить уведомления. Попробуйте ещё раз.",
  },
} as const;
