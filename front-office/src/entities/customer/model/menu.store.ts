import { defineStore } from "pinia";

import { initialMenuState, menuStoreId } from "./menu.store.constants";
import { getMenuApi } from "./menu.store.dependencies";
import type { MenuState } from "./menu.store.types";

export const useMenuStore = defineStore(menuStoreId, {
  state: (): MenuState => ({ ...initialMenuState }),
  actions: {
    load(force = false): Promise<void> {
      if (this.loadPromise !== null) {
        return this.loadPromise;
      }

      if (!force && this.status === "ready") {
        return Promise.resolve();
      }

      this.status = "loading";
      this.menu = null;

      const loadPromise = getMenuApi()
        .getMenu()
        .then((menu) => {
          this.menu = menu;
          this.status = "ready";
        })
        .catch(() => {
          this.status = "error";
        })
        .finally(() => {
          this.loadPromise = null;
        });

      this.loadPromise = loadPromise;

      return loadPromise;
    },
  },
});
