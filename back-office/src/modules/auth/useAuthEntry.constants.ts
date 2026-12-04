export const OTP_MAX_ATTEMPTS = 5;
export const OTP_PATTERN = /^\d{6}$/;
export const COOLDOWN_SECOND_MS = 1000;

export const AUTH_MESSAGES = {
  accessDenied: "Для этого номера нет доступа. Обратитесь к администратору.",
  sendUncertain:
    "Не удалось подтвердить отправку. Проверьте номер или обратитесь к администратору.",
  cooldown: "Не удалось отправить код повторно.",
  verifyUnavailable: "Не удалось подтвердить вход. Попробуйте ещё раз.",
  verifyUncertain:
    "Не удалось подтвердить вход. Начните заново, чтобы запросить новый код.",
  logoutFailure: "Не удалось завершить сеанс. Попробуйте ещё раз.",
} as const;
