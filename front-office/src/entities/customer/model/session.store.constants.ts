import type { SessionState } from "./session.store.types";

export const sessionStatuses = {
  anonymous: "anonymous",
  authenticated: "authenticated",
  unknown: "unknown",
} as const;

export const sessionMessages = {
  dependenciesNotConfigured: "Зависимости сессии не настроены.",
  expiredOtpCode: "Срок действия кода истёк. Запросите новый код.",
  invalidOtpCode: "Неверный код. Проверьте цифры в СМС.",
  otpRateLimited: "Подождите, прежде чем запрашивать код снова.",
  operationFailed: "Не удалось выполнить операцию сессии.",
  requestOtp: "Не удалось отправить код. Попробуйте ещё раз.",
  otpDeliveryUnconfirmed:
    "Не удалось подтвердить отправку СМС. Если код пришёл, введите его. Если нет, запросите код ещё раз.",
  restore: "Не удалось восстановить сессию. Попробуйте ещё раз.",
  contextRejected: "Войдите в клиентское приложение по телефону.",
  verifyOtp: "Не удалось подтвердить код. Попробуйте ещё раз.",
  completeRegistration: "Не удалось сохранить имя. Попробуйте ещё раз.",
} as const;

export const sessionErrorCodes = {
  expiredOtpCode: "AUTH_CODE_EXPIRED",
  invalidOtpCode: "AUTH_CODE_INVALID",
  otpRateLimited: "AUTH_RATE_LIMITED",
} as const;

export const initialSessionState: SessionState = {
  accessToken: null,
  accessTokenExpiresAt: 0,
  generation: 0,
  currentUser: null,
  errorMessage: null,
  otpRequestId: 0,
  otpRequests: {},
  pendingPhone: null,
  restorePromise: null,
  registrationPending: false,
  status: sessionStatuses.unknown,
};

export const anonymousSessionState: SessionState = {
  ...initialSessionState,
  status: sessionStatuses.anonymous,
};
