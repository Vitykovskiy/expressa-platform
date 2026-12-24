import type { AuthApi } from "@/shared/api/auth.api.types";
import type { CustomerOrdersApi } from "@/shared/api/orders.api.types";
import type { PublicMenuApi } from "@/shared/api/public-menu.api.types";
import type { PushApi } from "@/shared/api/push.api.types";

declare module "pinia" {
  interface PiniaCustomProperties {
    readonly $api: {
      auth: AuthApi;
      menu: PublicMenuApi;
      orders: CustomerOrdersApi;
      push: PushApi;
    };
  }
}
