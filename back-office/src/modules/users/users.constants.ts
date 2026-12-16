import type { CustomerOrderStage } from "./users.types";

export const EMPLOYEES_ENDPOINT = "/api/v3/backoffice/employees";
export const DEFAULT_EMPLOYEE_ROLE = "barista";
export const CUSTOMERS_ENDPOINT = "/api/v3/backoffice/customers";
export const CUSTOMER_ORDERS_ENDPOINT = "/api/v3/backoffice/orders/by-customer";
export const ACCOUNTS_ENDPOINT = "/api/v3/backoffice/users";
export const USER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const USER_PHONE_PATTERN = /^\+7\d{10}$/;
export const CUSTOMER_DATE_FORMAT = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Moscow",
});
export const CUSTOMER_EVENT_FORMAT = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});
export const CUSTOMER_ORDER_STATUS: Readonly<
  Record<CustomerOrderStage, string>
> = {
  CREATED: "Новый",
  ACCEPTED: "Подтверждён",
  PREPARING: "Готовится",
  READY: "Готов",
  ISSUED: "Выдан",
};

export const USER_COMMAND_ERRORS: Readonly<
  Record<string, { readonly status: number; readonly message: string }>
> = {
  VALIDATION_ERROR: {
    status: 400,
    message: "Проверьте имя, телефон и выбранную роль.",
  },
  USER_PHONE_CONFLICT: {
    status: 409,
    message:
      "Сотрудник с таким номером уже существует. Измените доступ в его карточке.",
  },
  USER_NAME_CONFLICT: {
    status: 409,
    message:
      "У аккаунта с этим номером другое имя. Уточните имя и сохраните новый черновик.",
  },
  USER_ACCESS_CONFLICT: {
    status: 409,
    message:
      "Не удалось изменить рабочий доступ. Проверьте, может ли сотрудник войти и останется ли другой администратор с доступом.",
  },
  USER_NOT_FOUND: {
    status: 404,
    message: "Пользователь больше не найден. Обновите список.",
  },
};
