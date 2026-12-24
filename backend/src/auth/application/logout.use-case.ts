import type { AuthCrypto } from "./auth-crypto.types";
import type { AuthRepository } from "./auth-repository.types";
import type { Clock } from "./clock.types";
import { AccessDeniedError } from "../domain/auth.errors";
import type { LogoutPushSubscription } from "./logout.use-case.types";
import { readRefreshTokenSessionId } from "./refresh-token";

export class LogoutUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Logout storage is unavailable.", { cause });
  }
}

export class LogoutUseCase {
  constructor(
    private readonly repository: Pick<
      AuthRepository,
      "logoutSession" | "logoutSessionWithPushSubscription"
    >,
    private readonly crypto: AuthCrypto,
    private readonly clock: Clock,
  ) {}

  async execute(
    refreshToken: string,
    subscription: LogoutPushSubscription | null,
  ): Promise<void> {
    if (subscription === null) {
      return this.logoutSession(refreshToken);
    }

    const sessionId = readRefreshTokenSessionId(refreshToken);
    const refreshHash = this.crypto.hashRefreshToken(refreshToken);

    try {
      await this.repository.logoutSessionWithPushSubscription(
        sessionId,
        refreshHash,
        subscription,
        this.clock.now(),
      );
    } catch (error) {
      throw new LogoutUnavailableError(error);
    }
  }

  private async logoutSession(refreshToken: string): Promise<void> {
    const sessionId = readRefreshTokenSessionId(refreshToken);

    if (sessionId === null) {
      throw new AccessDeniedError();
    }

    const refreshHash = this.crypto.hashRefreshToken(refreshToken);

    if (refreshHash === null) {
      throw new AccessDeniedError();
    }

    try {
      await this.repository.logoutSession(
        sessionId,
        refreshHash,
        this.clock.now(),
      );
    } catch (error) {
      throw new LogoutUnavailableError(error);
    }
  }
}
