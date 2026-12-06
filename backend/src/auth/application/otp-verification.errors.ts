export class SessionCreationUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Session creation is unavailable.", { cause });
  }
}
