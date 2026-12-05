import type { Pool, PoolClient } from "pg";
import { DatabaseError } from "pg";
import { postgresCommitRejectionSources } from "./postgres-commit.constants";

class PostgresClientLease {
  private firstConnectionFailure: Error | undefined;

  private unacknowledgedCommit = false;

  private readonly recordConnectionFailure = (error: Error): void => {
    this.firstConnectionFailure ??= error;
  };

  constructor(readonly client: PoolClient) {
    client.on("error", this.recordConnectionFailure);
  }

  get connectionFailure(): Error | undefined {
    return this.firstConnectionFailure;
  }

  // При неизвестном исходе COMMIT откат уже не докажет, что запись не состоялась.
  get commitOutcomeUnknown(): boolean {
    return this.unacknowledgedCommit;
  }

  throwIfConnectionFailed(): void {
    if (this.firstConnectionFailure !== undefined) {
      throw this.firstConnectionFailure;
    }
  }

  async commit(): Promise<void> {
    this.throwIfConnectionFailed();

    let command: string;

    try {
      const result = await this.client.query("COMMIT");

      command = result.command;
    } catch (error) {
      if (
        error !== this.connectionFailure &&
        isDefiniteCommitRejection(error)
      ) {
        throw error;
      }

      // Таймер драйвера может отклонить Promise, пока сервер выполняет COMMIT.
      return this.rejectUnacknowledgedCommit(error);
    }

    if (command === "COMMIT") {
      return;
    }

    if (command === "ROLLBACK") {
      throw new Error("PostgreSQL rolled back instead of committing");
    }

    this.rejectUnacknowledgedCommit(
      new Error("PostgreSQL returned an unexpected COMMIT command tag"),
    );
  }

  release(discard: boolean): void {
    this.client.off("error", this.recordConnectionFailure);
    this.client.release(
      discard ||
        this.commitOutcomeUnknown ||
        this.connectionFailure !== undefined,
    );
  }

  private rejectUnacknowledgedCommit(error: unknown): never {
    this.unacknowledgedCommit = true;
    const connectionFailure = this.connectionFailure;
    const errors =
      connectionFailure !== undefined && connectionFailure !== error
        ? [error, connectionFailure]
        : [error];

    throw new AggregateError(
      errors,
      "PostgreSQL transaction commit was not acknowledged",
      { cause: error },
    );
  }
}

export function isDefiniteCommitRejection(error: unknown): boolean {
  if (
    !(error instanceof DatabaseError) ||
    error.severity !== "ERROR" ||
    typeof error.code !== "string"
  ) {
    return false;
  }

  // pg ждёт ReadyForQuery. Даже ErrorResponse может прийти после CommandComplete.
  const rejectionSource = postgresCommitRejectionSources.get(error.code);

  return (
    rejectionSource !== undefined &&
    error.file === rejectionSource.file &&
    error.routine === rejectionSource.routine
  );
}

export function checkoutPostgresClient(
  pool: Pool,
): Promise<PostgresClientLease> {
  return new Promise((resolve, reject) => {
    pool.connect((error, client) => {
      if (error !== undefined || client === undefined) {
        reject(error ?? new Error("PostgreSQL checkout returned no client"));

        return;
      }

      // Пул снимает свой обработчик до вызова callback.
      resolve(new PostgresClientLease(client));
    });
  });
}
