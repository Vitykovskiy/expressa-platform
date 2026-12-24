import { createPinia } from "pinia";
import { markRaw, type App } from "vue";

import { createAuthApi } from "@/shared/api/auth.api";
import { apiClientKey, type ApiClient } from "@/shared/api/client";
import { createOrdersApi } from "@/shared/api/orders.api";
import { createPublicMenuApi } from "@/shared/api/public-menu.api";
import { createPushApi } from "@/shared/api/push.api";
import { vuetify } from "./plugins/vuetify";

export function installPlugins(app: App, client: ApiClient): void {
  const pinia = createPinia();
  const api = markRaw({
    auth: createAuthApi(client),
    menu: createPublicMenuApi(client),
    orders: createOrdersApi(client),
    push: createPushApi(client),
  });

  pinia.use(() => ({ $api: api }));
  app.provide(apiClientKey, client);
  app.use(pinia);
  app.use(vuetify);
}
