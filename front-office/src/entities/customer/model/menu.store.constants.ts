import type { MenuState } from "./menu.store.types";

export const menuStoreId = "menu";

export const menuMessages = {
  loadFailed: "Не удалось загрузить меню",
} as const;

export const initialMenuState: MenuState = {
  loadPromise: null,
  menu: null,
  status: "idle",
};
