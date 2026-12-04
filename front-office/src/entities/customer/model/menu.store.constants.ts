import type { MenuState } from "./menu.store.types";

export const menuStoreId = "menu";

export const menuMessages = {
  dependenciesNotConfigured: "Зависимости меню не настроены.",
  loadFailed: "Не удалось загрузить меню. Попробуйте ещё раз.",
} as const;

export const initialMenuState: MenuState = {
  loadPromise: null,
  menu: null,
  status: "idle",
};
