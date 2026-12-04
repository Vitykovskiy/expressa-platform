import { routePaths } from "@/shared/config/customer-routes.constants";

export const authReturnBlockedPaths = new Set<string>([
  routePaths.authPhone,
  routePaths.authCode,
  routePaths.authName,
]);
