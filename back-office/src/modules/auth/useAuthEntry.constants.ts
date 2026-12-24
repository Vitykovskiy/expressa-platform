export const OTP_MAX_ATTEMPTS = 5;
export const OTP_PATTERN = /^\d{6}$/;
export const COOLDOWN_SECOND_MS = 1000;

export const AUTH_MESSAGES = {
  accessDenied: "Для этого номера нет доступа. Обратитесь к администратору.",
  invalidPhone: "Введите корректный номер телефона.",
  reused: "Код уже отправлен",
  unconfirmed: "Если код пришёл, введите его.",
  test: "Введите тестовый код для входа.",
  reusedTest: "Тестовый код уже доступен.",
  sendUncertain: "Не удалось запросить код. Попробуйте ещё раз.",
  rateLimited: "Слишком много запросов. Попробуйте позже.",
  invalidCode: "Неверный код. Проверьте цифры в сообщении.",
  codeExpired: "Срок действия кода истёк. Запросите новый код.",
  codeExhausted: "Попытки ввода закончились. Запросите новый код.",
  verifyUnavailable: "Не удалось подтвердить вход. Попробуйте ещё раз.",
  verifyUncertain:
    "Не удалось подтвердить вход. Начните заново, чтобы запросить новый код.",
  logoutFailure: "Не удалось завершить сеанс. Нажмите «Начать заново» ещё раз.",
} as const;
