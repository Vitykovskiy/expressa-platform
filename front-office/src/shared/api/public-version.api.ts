import type { ApiRequestClient } from "./client.types";
import { releaseVersionPattern } from "./public-version.api.constants";

function isVersionResponse(value: unknown): value is { version: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "version" in value &&
    typeof value.version === "string" &&
    value.version.trim() === value.version &&
    releaseVersionPattern.test(value.version)
  );
}

export async function readServerVersion(
  client: ApiRequestClient,
  signal: AbortSignal,
): Promise<string> {
  const response = await client.request("/public/version", isVersionResponse, {
    method: "GET",
    expectedStatus: 200,
    cache: "no-store",
    credentials: "omit",
    signal,
  });

  return response.version;
}
