export function readRefreshTokenSessionId(value: string): string | null {
  const [sessionId, secret, extra] = value.split(".");

  if (
    sessionId === undefined ||
    secret === undefined ||
    secret === "" ||
    extra !== undefined
  ) {
    return null;
  }

  const sessionIdPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  return sessionIdPattern.test(sessionId) ? sessionId : null;
}
