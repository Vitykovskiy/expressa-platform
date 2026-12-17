import {
  expiredOtpQueryReason,
  routePaths,
} from "@/shared/config/customer-routes.constants";
import { authReturnBlockedPaths } from "./auth-return.constants";

export function getSafeAuthReturnTo(
  value: unknown,
  origin?: string,
): string | undefined {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.includes("\\") ||
    /%5c/iu.test(value)
  ) {
    return undefined;
  }

  try {
    const baseOrigin = origin ?? window.location.origin;
    const target = new URL(value, baseOrigin);
    const decodedPathname = decodeURIComponent(target.pathname);
    const normalizedPathname =
      decodedPathname.replace(/\/+$/u, "").toLowerCase() || "/";

    if (target.origin !== baseOrigin) {
      return undefined;
    }

    if (
      decodedPathname.startsWith("//") ||
      decodedPathname.includes("\\") ||
      authReturnBlockedPaths.has(normalizedPathname)
    ) {
      return undefined;
    }

    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return undefined;
  }
}

export function getSafeAuthReturnQuery(value: unknown): { returnTo?: string } {
  const returnTo = getSafeAuthReturnTo(value);

  return returnTo === undefined ? {} : { returnTo };
}

export function getOtpCodeEntryRedirect(
  expiresAt: number | null,
  observedAt: number,
  returnTo: unknown,
  origin: string,
  deliveryUnconfirmed = false,
) {
  if (deliveryUnconfirmed || (expiresAt !== null && observedAt < expiresAt)) {
    return null;
  }

  return {
    path: routePaths.authPhone,
    query: {
      returnTo: getSafeAuthReturnTo(returnTo, origin),
      reason: expiresAt === null ? undefined : expiredOtpQueryReason,
    },
  };
}
