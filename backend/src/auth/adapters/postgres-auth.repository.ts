import { staffUsersMembershipLock } from "../../staff-users/adapters/staff-users-lock.constants";
import { checkoutPostgresClient } from "../../platform/database/postgres-client-lease";
import { DatabaseError } from "pg";
import type { Pool, PoolClient } from "pg";
import type {
  AuthRepository,
  AuthSession,
  AuthUser,
  OtpChallengeDraft,
  OtpChallengeReservation,
  OtpAuthentication,
  OtpRecipient,
  OtpRequest,
  OtpReservationRateLimit,
  PreparedOtpDelivery,
  SessionLogout,
  SessionRotation,
  SessionWithUser,
  StaffOtpDispatchResult,
  StoredOtpChallenge,
} from "../application/auth-repository.types";
import type { LogoutPushSubscription } from "../application/logout.use-case.types";
import { SessionCreationUnavailableError } from "../application/otp-verification.errors";
import {
  accountMembershipColumns,
  accountMembershipJoins,
} from "./account-membership.constants";
import { readAccountMemberships, readAuthContext } from "./account-membership";
import type { AuthContext } from "../domain/auth.types";
import type { RussianPhone } from "../domain/phone.types";
import { OtpRateLimitedError } from "../domain/auth.errors";
import {
  otpMaxAttempts,
  otpResendIntervalMs,
  otpSecurityPhoneLimit,
  otpSecurityProviderLimit,
  otpSecuritySourceLimit,
  otpSecurityWindowMs,
} from "../domain/otp-policy.constants";
import type {
  AuthClientLease,
  DatabaseRow,
  StaffOtpReservation,
} from "./postgres-auth.repository.types";
import {
  databaseNetworkErrorCodes,
  pgConnectionFailureMessages,
  postgresAvailabilityCodes,
} from "./postgres-auth.repository.constants";

class SessionIdConflictError extends Error {}

class AuthRollbackFailedError extends AggregateError {}

async function reserveOtpSecurityThrottle(
  client: PoolClient,
  phoneE164: string,
  sourceId: string,
  now: Date,
): Promise<void> {
  for (const [scope, key, limit] of [
    ["phone", phoneE164, otpSecurityPhoneLimit],
    ["source", sourceId, otpSecuritySourceLimit],
    ["provider", "sms", otpSecurityProviderLimit],
  ] as const) {
    await reserveOtpThrottleBucket(client, scope, key, limit, now);
  }
}

async function reserveOtpThrottleBucket(
  client: PoolClient,
  scope: "phone" | "source" | "provider",
  key: string,
  limit: number,
  now: Date,
): Promise<void> {
  const result = await client.query<DatabaseRow>(
    `INSERT INTO auth_otp_security_throttles
         (scope, throttle_key, window_started_at, attempts)
       VALUES ($1, $2, $3, 1)
       ON CONFLICT (scope, throttle_key) DO UPDATE
       SET window_started_at = CASE
             WHEN auth_otp_security_throttles.window_started_at <= $3 - ($4 * interval '1 millisecond')
             THEN $3 ELSE auth_otp_security_throttles.window_started_at END,
           attempts = CASE
             WHEN auth_otp_security_throttles.window_started_at <= $3 - ($4 * interval '1 millisecond')
             THEN 1 ELSE auth_otp_security_throttles.attempts + 1 END
       RETURNING window_started_at, attempts`,
    [scope, key, now, otpSecurityWindowMs],
  );
  const row = result.rows[0];

  if (row === undefined) {
    throw new Error("Missing throttle result.");
  }

  const attempts = Number(row.attempts);

  if (attempts > limit) {
    const windowStartedAt = readDate(row, "window_started_at");
    const remainingMs =
      otpSecurityWindowMs - (now.getTime() - windowStartedAt.getTime());

    throw new OtpRateLimitedError(Math.max(1, Math.ceil(remainingMs / 1_000)));
  }
}

async function reserveRejectedOtpSource(
  client: PoolClient,
  sourceId: string,
  now: Date,
): Promise<void> {
  await reserveOtpThrottleBucket(
    client,
    "source",
    sourceId,
    otpSecuritySourceLimit,
    now,
  );
}

async function lockOtpPhone(
  client: PoolClient,
  phoneE164: RussianPhone,
): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    phoneE164,
  ]);
}

async function reserveLockedChallenge(
  client: PoolClient,
  request: OtpRequest,
  draft: OtpChallengeDraft,
): Promise<OtpChallengeReservation> {
  const { phoneE164, sentAt, sourceId } = request;
  const { challengeId, codeHash, expiresAt } = draft;

  const latest = await client.query<DatabaseRow>(
    `SELECT sent_at
     FROM otp_challenges
     WHERE phone_e164 = $1 AND consumed_at IS NULL AND attempts < $2
     ORDER BY sent_at DESC
     LIMIT 1`,
    [phoneE164, otpMaxAttempts],
  );
  const latestChallenge = latest.rows[0];

  if (latestChallenge !== undefined) {
    const latestSentAt = readDate(latestChallenge, "sent_at");
    const elapsedMs = sentAt.getTime() - latestSentAt.getTime();

    if (elapsedMs < otpResendIntervalMs) {
      return {
        status: "rate_limited",
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((otpResendIntervalMs - elapsedMs) / 1_000),
        ),
      };
    }
  }

  await reserveOtpSecurityThrottle(client, phoneE164, sourceId, sentAt);
  await client.query(
    `UPDATE otp_challenges
     SET consumed_at = GREATEST($2, sent_at)
     WHERE phone_e164 = $1 AND consumed_at IS NULL`,
    [phoneE164, sentAt],
  );
  const result = await client.query<DatabaseRow>(
    `INSERT INTO otp_challenges (id, phone_e164, code_hash, expires_at, sent_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, code_hash, expires_at, consumed_at, sent_at, attempts`,
    [challengeId, phoneE164, codeHash, expiresAt, sentAt],
  );

  return {
    status: "created",
    challenge: parseRequiredRow(result.rows[0], parseOtpChallenge),
  };
}

async function withOtpRateLimit<Result>(
  reserve: () => Promise<Result>,
): Promise<Result | OtpReservationRateLimit> {
  try {
    return await reserve();
  } catch (error) {
    if (error instanceof OtpRateLimitedError) {
      return {
        status: "rate_limited",
        retryAfterSeconds: error.retryAfterSeconds,
      };
    }

    throw error;
  }
}

export class PostgresAuthRepository implements AuthRepository {
  constructor(private readonly pool: Pool) {}

  async reserveStaffOtpAndStart(
    recipient: OtpRecipient,
    prepareDelivery: (sentAt: Date) => PreparedOtpDelivery,
  ): Promise<StaffOtpDispatchResult> {
    const lease = await checkoutPostgresClient(this.pool);
    const { client } = lease;
    let membershipUnlockConfirmed = false;

    try {
      lease.throwIfConnectionFailed();
      // Та же блокировка, что у команд изменения доступа, удерживается и после COMMIT.
      await client.query(
        "SELECT pg_advisory_lock_shared(hashtextextended($1, 0))",
        [staffUsersMembershipLock],
      );
      const reservation = await this.reserveStaffOtp(
        lease,
        recipient,
        prepareDelivery,
      );

      if (lease.connectionFailure !== undefined) {
        // Подтверждённый COMMIT сохраняется. Без удерживаемого допуска отправку не начинаем.
        return reservation.status === "created"
          ? { status: "admission_lost", membershipUnlockFailed: true }
          : { ...reservation, membershipUnlockFailed: true };
      }

      const result =
        reservation.status === "created"
          ? await this.startReservedStaffOtp(lease, reservation.delivery)
          : reservation;

      if (result.status === "admission_lost") {
        return result;
      }

      try {
        const unlock = await client.query<{ unlocked: boolean }>(
          "SELECT pg_advisory_unlock_shared(hashtextextended($1, 0)) AS unlocked",
          [staffUsersMembershipLock],
        );

        membershipUnlockConfirmed = unlock.rows[0]?.unlocked === true;
      } catch {
        // Неясное освобождение закрывает соединение. Результат отправки всё равно обрабатывается.
        return { ...result, membershipUnlockFailed: true };
      }

      return membershipUnlockConfirmed
        ? result
        : { ...result, membershipUnlockFailed: true };
    } finally {
      lease.release(!membershipUnlockConfirmed);
    }
  }

  async recordRejectedOtpRequest(sourceId: string, now: Date): Promise<void> {
    await this.withTransaction((client) =>
      reserveRejectedOtpSource(client, sourceId, now),
    );
  }

  async findOpenOtpChallenge(
    phoneE164: string,
  ): Promise<StoredOtpChallenge | null> {
    try {
      const result = await this.pool.query<DatabaseRow>(
        `SELECT id, code_hash, expires_at, consumed_at, sent_at, attempts
         FROM otp_challenges
         WHERE phone_e164 = $1 AND consumed_at IS NULL
         ORDER BY sent_at DESC
         LIMIT 1`,
        [phoneE164],
      );

      return parseOptionalRow(result.rows[0], parseOtpChallenge);
    } catch (error) {
      rethrowSessionStorageFailure(error);
    }
  }

  async reserveOtpChallenge(
    phoneE164: RussianPhone,
    codeHash: string,
    expiresAt: Date,
    sentAt: Date,
    challengeId: string,
    sourceId = "direct",
  ): Promise<OtpChallengeReservation> {
    return withOtpRateLimit(() =>
      this.withTransaction(async (client) => {
        await lockOtpPhone(client, phoneE164);

        return reserveLockedChallenge(
          client,
          { phoneE164, sentAt, sourceId },
          { challengeId, codeHash, expiresAt },
        );
      }),
    );
  }

  async invalidateOtpChallenge(challengeId: string, now: Date): Promise<void> {
    await this.pool.query(
      `UPDATE otp_challenges
       SET consumed_at = GREATEST($2, sent_at)
       WHERE id = $1 AND consumed_at IS NULL`,
      [challengeId, now],
    );
  }

  async verifyOtpAndCreateSessionForChallenge(
    phoneE164: string,
    expectedChallengeId: string,
    codeHash: string,
    now: Date,
    sessionId: string,
    refreshTokenHash: string,
    sessionExpiresAt: Date,
    sessionContext: AuthContext,
  ): Promise<OtpAuthentication> {
    try {
      return await this.withTransaction(async (client) => {
        const selected = await client.query<DatabaseRow>(
          `SELECT id, code_hash, expires_at, consumed_at, sent_at, attempts
         FROM otp_challenges
         WHERE phone_e164 = $1 AND consumed_at IS NULL
         ORDER BY sent_at DESC
         LIMIT 1
         FOR UPDATE`,
          [phoneE164],
        );
        const challenge = parseOptionalRow(selected.rows[0], parseOtpChallenge);

        if (challenge === null || challenge.id !== expectedChallengeId) {
          return { status: "unavailable", challenge: null };
        }

        const checkedAt = await readDatabaseTime(client);

        if (challenge.expiresAt <= checkedAt) {
          return { status: "expired" };
        }

        if (challenge.attempts >= otpMaxAttempts) {
          return { status: "invalid", challenge };
        }

        if (challenge.codeHash !== codeHash) {
          const attempted = await client.query<DatabaseRow>(
            `UPDATE otp_challenges
           SET attempts = attempts + 1
           WHERE id = $1
           RETURNING id, code_hash, expires_at, consumed_at, sent_at, attempts`,
            [challenge.id],
          );

          return {
            status: "invalid",
            challenge: parseRequiredRow(attempted.rows[0], parseOtpChallenge),
          };
        }

        await client.query(
          `UPDATE otp_challenges
         SET consumed_at = GREATEST($2, sent_at)
         WHERE id = $1`,
          [challenge.id, now],
        );
        const userRow = await this.lockAccountForOtpSession(
          client,
          phoneE164,
          sessionContext,
        );

        if (userRow === undefined) {
          if (sessionContext === "staff") {
            return { status: "access_denied" };
          }

          throw new Error("Missing OTP account.");
        }

        if (readNullableDate(userRow, "blocked_at") !== null) {
          return sessionContext === "staff"
            ? { status: "access_denied" }
            : { status: "unavailable", challenge: null };
        }

        const memberships = await client.query<DatabaseRow>(
          `SELECT ${accountMembershipColumns} FROM users ${accountMembershipJoins} WHERE users.id = $1`,
          [readString(userRow, "id")],
        );
        const membership = memberships.rows[0];

        if (membership === undefined) {
          throw new Error("Missing account memberships.");
        }

        const user = parseAuthUser({
          ...userRow,
          ...membership,
          context: sessionContext,
        });

        if (
          sessionContext === "staff" &&
          user.employee?.accessEnabled !== true
        ) {
          return { status: "access_denied" };
        }

        const sessionResult = await client.query<DatabaseRow>(
          `INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, context)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING
         RETURNING id, user_id, context, refresh_token_hash, expires_at, revoked_at, created_at, rotated_at`,
          [
            sessionId,
            user.id,
            refreshTokenHash,
            sessionExpiresAt,
            sessionContext,
          ],
        );

        if (sessionResult.rows[0] === undefined) {
          throw new SessionIdConflictError();
        }

        return {
          status: "authenticated",
          user,
          session: parseRequiredRow(sessionResult.rows[0], parseSession),
        };
      });
    } catch (error) {
      if (error instanceof SessionIdConflictError) {
        return { status: "session_conflict" };
      }

      rethrowSessionStorageFailure(error);
    }
  }

  async findSessionWithUser(
    sessionId: string,
    now: Date,
  ): Promise<SessionWithUser | null> {
    const result = await this.pool.query<DatabaseRow>(
      `SELECT sessions.id, sessions.user_id, sessions.context, sessions.refresh_token_hash, sessions.expires_at,
              sessions.revoked_at, sessions.created_at, sessions.rotated_at,
              users.id AS current_user_id, users.phone_e164 AS current_user_phone_e164,
              ${accountMembershipColumns}
       FROM sessions
       JOIN users ON users.id = sessions.user_id
       ${accountMembershipJoins}
       WHERE sessions.id = $1 AND sessions.revoked_at IS NULL AND sessions.expires_at > $2
         AND users.blocked_at IS NULL`,
      [sessionId, now],
    );

    return parseOptionalRow(result.rows[0], parseSessionWithUser);
  }

  async rotateSession(
    sessionId: string,
    expectedRefreshTokenHash: string,
    nextRefreshTokenHash: string,
    now: Date,
  ): Promise<SessionRotation> {
    return this.withTransaction(async (client) => {
      // Учётная запись блокируется перед сессией, как при блокировке пользователя и смене роли.
      const account = await client.query<DatabaseRow>(
        `SELECT users.id, users.blocked_at
         FROM users JOIN sessions ON sessions.user_id = users.id
         WHERE sessions.id = $1 FOR UPDATE OF users`,
        [sessionId],
      );

      if (
        account.rows[0] === undefined ||
        readNullableDate(account.rows[0], "blocked_at") !== null
      ) {
        return { status: "unavailable" };
      }

      const selected = await client.query<DatabaseRow>(
        `SELECT sessions.id, sessions.user_id, sessions.context, sessions.refresh_token_hash, sessions.expires_at,
                sessions.revoked_at, sessions.created_at, sessions.rotated_at,
                users.id AS current_user_id, users.phone_e164 AS current_user_phone_e164,
                ${accountMembershipColumns}
         FROM sessions
         JOIN users ON users.id = sessions.user_id
       ${accountMembershipJoins}
         WHERE sessions.id = $1
         FOR UPDATE OF sessions`,
        [sessionId],
      );
      const found = parseOptionalRow(selected.rows[0], parseSessionWithUser);

      if (found === null || found.session.revokedAt !== null) {
        return { status: "unavailable" };
      }

      const checkedAt = await readDatabaseTime(client);

      if (found.session.expiresAt <= checkedAt) {
        return { status: "unavailable" };
      }

      if (found.session.refreshTokenHash !== expectedRefreshTokenHash) {
        return {
          status: "mismatch",
          session: await this.revokeSession(client, found.session.id, now),
          user: found.user,
        };
      }

      const rotated = await client.query<DatabaseRow>(
        `UPDATE sessions
         SET refresh_token_hash = $2, rotated_at = GREATEST($3, created_at)
         WHERE id = $1
         RETURNING id, user_id, context, refresh_token_hash, expires_at, revoked_at, created_at, rotated_at`,
        [found.session.id, nextRefreshTokenHash, now],
      );

      return {
        status: "rotated",
        session: parseRequiredRow(rotated.rows[0], parseSession),
        user: found.user,
      };
    });
  }

  async logoutSession(
    sessionId: string,
    expectedRefreshTokenHash: string,
    now: Date,
  ): Promise<SessionLogout> {
    return this.withTransaction(async (client) => {
      const session = await this.findSessionForLogout(client, sessionId);

      if (
        session === null ||
        session.revokedAt !== null ||
        session.refreshTokenHash !== expectedRefreshTokenHash
      ) {
        return { status: "unavailable" };
      }

      return {
        status: "revoked",
        session: await this.revokeSession(client, session.id, now),
      };
    });
  }

  async logoutSessionWithPushSubscription(
    sessionId: string | null,
    expectedRefreshHash: string | null,
    subscription: LogoutPushSubscription,
    now: Date,
  ): Promise<SessionLogout> {
    return this.withTransaction(async (client) => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
        [staffUsersMembershipLock],
      );
      if (sessionId !== null) {
        await this.lockAccountMembershipsForLogout(client, sessionId);
      }

      const session =
        sessionId === null
          ? null
          : await this.findSessionForLogout(client, sessionId);

      if (
        session !== null &&
        expectedRefreshHash !== null &&
        session.refreshTokenHash === expectedRefreshHash &&
        (session.revokedAt !== null ||
          session.expiresAt > (await readDatabaseTime(client)))
      ) {
        await this.deletePushSubscription(
          client,
          session.userId,
          session.context,
          subscription,
        );

        if (session.revokedAt !== null) {
          return { status: "unavailable" };
        }

        return {
          status: "revoked",
          session: await this.revokeSession(client, session.id, now),
        };
      }

      await client.query(
        `DELETE FROM push_subscriptions
         WHERE endpoint = $1 AND p256dh = $2 AND auth = $3`,
        [subscription.endpoint, subscription.p256dh, subscription.auth],
      );

      return { status: "unavailable" };
    });
  }

  async findCurrentUser(
    sessionId: string,
    now: Date,
  ): Promise<AuthUser | null> {
    const result = await this.pool.query<DatabaseRow>(
      `SELECT users.id, users.phone_e164, sessions.context, ${accountMembershipColumns}
       FROM sessions
       JOIN users ON users.id = sessions.user_id
       ${accountMembershipJoins}
       WHERE sessions.id = $1 AND sessions.revoked_at IS NULL AND sessions.expires_at > $2
         AND users.blocked_at IS NULL`,
      [sessionId, now],
    );

    return parseOptionalRow(result.rows[0], parseAuthUser);
  }

  private async withTransaction<Result>(
    operation: (client: PoolClient) => Promise<Result>,
  ): Promise<Result> {
    const lease = await checkoutPostgresClient(this.pool);
    let discardClient = false;

    try {
      return await this.runTransaction(lease, operation);
    } catch (error) {
      discardClient = error instanceof AuthRollbackFailedError;
      throw error;
    } finally {
      lease.release(discardClient);
    }
  }

  private async reserveStaffOtp(
    lease: AuthClientLease,
    recipient: OtpRecipient,
    prepareDelivery: (sentAt: Date) => PreparedOtpDelivery,
  ): Promise<StaffOtpReservation> {
    return withOtpRateLimit(() =>
      this.runTransaction(
        lease,
        async (client): Promise<StaffOtpReservation> => {
          const access = await client.query<{ allowed: boolean }>(
            `SELECT EXISTS (
             SELECT 1 FROM users
             JOIN employees ON employees.user_id = users.id
             WHERE users.phone_e164 = $1 AND users.account_context = 'staff'
               AND users.blocked_at IS NULL AND employees.access_disabled_at IS NULL
           ) AS allowed`,
            [recipient.phoneE164],
          );

          if (access.rows[0]?.allowed !== true) {
            await reserveRejectedOtpSource(
              client,
              recipient.sourceId,
              await readDatabaseTime(client),
            );

            return { status: "recipient_refused" };
          }

          await lockOtpPhone(client, recipient.phoneE164);
          const sentAt = await readDatabaseTime(client);
          const delivery = prepareDelivery(sentAt);
          const reservation = await reserveLockedChallenge(
            client,
            { ...recipient, sentAt },
            delivery,
          );

          return reservation.status === "created"
            ? { status: "created", delivery }
            : reservation;
        },
      ),
    );
  }

  private async startReservedStaffOtp(
    lease: AuthClientLease,
    delivery: PreparedOtpDelivery,
  ): Promise<StaffOtpDispatchResult> {
    let checkedAt: Date;

    try {
      checkedAt = await readDatabaseTime(lease.client);
      lease.throwIfConnectionFailed();
    } catch {
      return { status: "admission_lost", membershipUnlockFailed: true };
    }

    // После долгого COMMIT просроченный код не отправляем и не отменяем принятую запись.
    if (delivery.expiresAt <= checkedAt) {
      return { status: "reservation_expired" };
    }

    return {
      status: "started",
      challengeId: delivery.challengeId,
      delivery: delivery.start(),
    };
  }

  private async runTransaction<Result>(
    lease: AuthClientLease,
    operation: (client: PoolClient) => Promise<Result>,
  ): Promise<Result> {
    const { client } = lease;

    try {
      lease.throwIfConnectionFailed();
      await client.query("BEGIN");
      lease.throwIfConnectionFailed();
      const result = await operation(client);

      await lease.commit();

      return result;
    } catch (error) {
      if (lease.commitOutcomeUnknown) {
        throw error;
      }

      const connectionFailure = lease.connectionFailure;

      if (connectionFailure !== undefined) {
        if (error === connectionFailure) {
          throw connectionFailure;
        }

        throw new AggregateError(
          [error, connectionFailure],
          "Authentication transaction lost its connection.",
          { cause: connectionFailure },
        );
      }

      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        throw new AuthRollbackFailedError(
          [error, rollbackError],
          "Authentication transaction rollback failed.",
        );
      }

      throw error;
    }
  }

  private async lockAccountForOtpSession(
    client: PoolClient,
    phoneE164: string,
    context: AuthContext,
  ): Promise<DatabaseRow | undefined> {
    if (context === "customer") {
      await client.query(
        `INSERT INTO users (phone_e164, account_context)
         VALUES ($1, $2)
         ON CONFLICT (phone_e164, account_context) DO NOTHING`,
        [phoneE164, context],
      );
    }

    const result = await client.query<DatabaseRow>(
      `SELECT users.id, users.phone_e164, users.blocked_at
       FROM users
       WHERE phone_e164 = $1 AND account_context = $2
       FOR UPDATE`,
      [phoneE164, context],
    );

    return result.rows[0];
  }

  private async lockAccountMembershipsForLogout(
    client: PoolClient,
    sessionId: string,
  ): Promise<void> {
    const accounts = await client.query<DatabaseRow>(
      "SELECT users.id FROM users JOIN sessions ON sessions.user_id = users.id WHERE sessions.id = $1 FOR UPDATE OF users",
      [sessionId],
    );
    const accountId = accounts.rows[0]?.id;

    if (accountId === undefined) {
      return;
    }

    await client.query(
      "SELECT user_id FROM customers WHERE user_id = $1 FOR UPDATE",
      [accountId],
    );
    await client.query(
      "SELECT user_id FROM employees WHERE user_id = $1 FOR UPDATE",
      [accountId],
    );
  }

  private async findSessionForLogout(
    client: PoolClient,
    sessionId: string,
  ): Promise<AuthSession | null> {
    const selected = await client.query<DatabaseRow>(
      `SELECT id, user_id, context, refresh_token_hash, expires_at, revoked_at, created_at, rotated_at
       FROM sessions
       WHERE id = $1
       FOR UPDATE`,
      [sessionId],
    );

    return parseOptionalRow(selected.rows[0], parseSession);
  }

  private async revokeSession(
    client: PoolClient,
    sessionId: string,
    now: Date,
  ): Promise<AuthSession> {
    const revoked = await client.query<DatabaseRow>(
      `UPDATE sessions
       SET revoked_at = GREATEST($2, created_at)
       WHERE id = $1
       RETURNING id, user_id, context, refresh_token_hash, expires_at, revoked_at, created_at, rotated_at`,
      [sessionId, now],
    );

    return parseRequiredRow(revoked.rows[0], parseSession);
  }

  private async deletePushSubscription(
    client: PoolClient,
    userId: string,
    context: AuthContext,
    subscription: LogoutPushSubscription,
  ): Promise<void> {
    await client.query(
      `DELETE FROM push_subscriptions
       WHERE user_id = $1 AND endpoint = $2 AND p256dh = $3 AND auth = $4 AND context = $5`,
      [
        userId,
        subscription.endpoint,
        subscription.p256dh,
        subscription.auth,
        context,
      ],
    );
  }
}

async function readDatabaseTime(client: PoolClient): Promise<Date> {
  const result = await client.query<DatabaseRow>(
    "SELECT clock_timestamp() AS now",
  );

  return parseRequiredRow(result.rows[0], (row) => readDate(row, "now"));
}

function rethrowSessionStorageFailure(error: unknown): never {
  // При сбое отката исходная причина остаётся первой в AggregateError.
  const original: unknown =
    error instanceof AggregateError ? error.errors[0] : error;

  if (isConnectionFailure(error) || isConnectionFailure(original)) {
    throw new SessionCreationUnavailableError(error);
  }

  throw error;
}

function isConnectionFailure(error: unknown): boolean {
  if (error instanceof DatabaseError) {
    return (
      typeof error.code === "string" &&
      postgresAvailabilityCodes.has(error.code)
    );
  }

  if (!(error instanceof Error)) {
    return false;
  }

  return (
    ("code" in error &&
      typeof error.code === "string" &&
      databaseNetworkErrorCodes.has(error.code)) ||
    pgConnectionFailureMessages.has(error.message)
  );
}

function parseOptionalRow<Result>(
  row: DatabaseRow | undefined,
  parser: (row: DatabaseRow) => Result,
): Result | null {
  return row === undefined ? null : parser(row);
}

function parseRequiredRow<Result>(
  row: DatabaseRow | undefined,
  parser: (row: DatabaseRow) => Result,
): Result {
  if (row === undefined) {
    throw new Error("PostgreSQL returned no row");
  }

  return parser(row);
}

function parseOtpChallenge(row: DatabaseRow): StoredOtpChallenge {
  return {
    id: readString(row, "id"),
    codeHash: readString(row, "code_hash"),
    expiresAt: readDate(row, "expires_at"),
    consumedAt: readNullableDate(row, "consumed_at"),
    sentAt: readDate(row, "sent_at"),
    attempts: readAttempts(row),
  };
}

function parseAuthUser(row: DatabaseRow): AuthUser {
  return {
    id: readString(row, "id"),
    phoneE164: readString(row, "phone_e164"),
    ...readAccountMemberships(row, readAuthContext(row.context)),
  };
}

function parseSession(row: DatabaseRow): AuthSession {
  return {
    id: readString(row, "id"),
    userId: readString(row, "user_id"),
    context: readAuthContext(row.context),
    refreshTokenHash: readString(row, "refresh_token_hash"),
    expiresAt: readDate(row, "expires_at"),
    revokedAt: readNullableDate(row, "revoked_at"),
    createdAt: readDate(row, "created_at"),
    rotatedAt: readNullableDate(row, "rotated_at"),
  };
}

function parseSessionWithUser(row: DatabaseRow): SessionWithUser {
  return {
    session: parseSession(row),
    user: {
      id: readString(row, "current_user_id"),
      phoneE164: readString(row, "current_user_phone_e164"),
      ...readAccountMemberships(row, readAuthContext(row.context)),
    },
  };
}

function readString(row: DatabaseRow, key: string): string {
  const value = row[key];

  if (typeof value !== "string") {
    throw new Error("Invalid PostgreSQL row field: " + key);
  }

  return value;
}

function readDate(row: DatabaseRow, key: string): Date {
  const value = row[key];

  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new Error("Invalid PostgreSQL row field: " + key);
  }

  return value;
}

function readNullableDate(row: DatabaseRow, key: string): Date | null {
  const value = row[key];

  if (value === null) {
    return null;
  }

  return readDate(row, key);
}

function readAttempts(row: DatabaseRow): number {
  const value = row.attempts;

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 5
  ) {
    throw new Error("Invalid PostgreSQL row field: attempts");
  }

  return value;
}
