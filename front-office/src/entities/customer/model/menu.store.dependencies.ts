import {
  createPublicMenuApi,
  type PublicMenuApi,
} from "@/shared/api/public-menu.api";
import type { ApiClient } from "@/shared/api/client";
import { menuMessages } from "./menu.store.constants";

let menuApi: PublicMenuApi | undefined;

export function configureMenuStoreDependencies(apiClient: ApiClient): void {
  menuApi = createPublicMenuApi(apiClient);
}

export function getMenuApi(): PublicMenuApi {
  if (menuApi === undefined) {
    throw new Error(menuMessages.dependenciesNotConfigured);
  }

  return menuApi;
}
