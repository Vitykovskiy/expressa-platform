import refreshIcon from "./assets/refresh.svg?inline";

export const DEFAULT_SCREEN_STATE_ICON = "/operations/empty-clipboard.svg";

export const REFRESH_ICON = refreshIcon;

export const READ_FAILURE_DESCRIPTION = {
  offline: "Проверьте подключение к интернету и повторите попытку.",
  unavailable: "Не удалось загрузить данные. Попробуйте ещё раз.",
} as const;
