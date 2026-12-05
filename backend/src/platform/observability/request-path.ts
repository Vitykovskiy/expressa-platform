import type { RequestWithId } from "./request-observability.middleware.types";

export function getRequestPath(requestUrl: string | undefined): string {
  const path = requestUrl ?? "/";
  const queryStart = path.indexOf("?");

  return queryStart === -1 ? path : path.slice(0, queryStart) || "/";
}

export function getMatchedRoutePath(
  request: RequestWithId,
): string | undefined {
  const routePath = request.route?.path;

  if (typeof routePath !== "string") {
    return undefined;
  }

  return `${request.baseUrl ?? ""}${routePath}`;
}
