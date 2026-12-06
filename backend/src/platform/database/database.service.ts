import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Pool } from "pg";
import { observePostgresIdleErrors } from "./postgres-pool-errors";

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private pool: Pool | undefined;

  constructor(private readonly configuration: ConfigService) {}

  onModuleInit(): void {
    const connectionString = this.configuration.get<string>("DATABASE_URL");

    if (connectionString === undefined) {
      throw new Error("Invalid environment variable: DATABASE_URL");
    }

    const pool = new Pool({ connectionString });

    observePostgresIdleErrors(pool, (event) => {
      Logger.error(event, DatabaseService.name);
    });
    this.pool = pool;
  }

  get connectionPool(): Pool {
    if (this.pool === undefined) {
      throw new Error("Database connection pool is not initialized");
    }

    return this.pool;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
  }
}

export function createPoolProxy(database: DatabaseService): Pool {
  return new Proxy({} as Pool, {
    get: (_target, property) => {
      const value = database.connectionPool[property as keyof Pool];

      return typeof value === "function"
        ? value.bind(database.connectionPool)
        : value;
    },
  });
}
