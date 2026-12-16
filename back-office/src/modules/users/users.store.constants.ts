export const USERS_MESSAGES = {
  invalidPhone: "Введите телефон в формате +7 900 000-00-00.",
  invalidName: "Введите имя пользователя.",
  createFailed: "Не удалось добавить сотрудника. Попробуйте ещё раз.",
  roleFailed: "Не удалось назначить роль. Попробуйте ещё раз.",
  accessFailed: "Не удалось изменить рабочий доступ. Попробуйте ещё раз.",
  created: "Сотрудник добавлен.",
  roleChanged: "Роль назначена.",
  accessRevoked: "Рабочий доступ закрыт.",
  accessRestored: "Рабочий доступ восстановлен.",
  customerBlockUnconfirmed:
    "Не удалось подтвердить изменение. Проверьте статус клиента.",
  customerBlocked: "Заказы для клиента заблокированы.",
  customerUnblocked: "Заказы для клиента разрешены.",
} as const;
