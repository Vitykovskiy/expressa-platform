import type { Pool } from "pg";
import { withExclusiveCatalogTransaction } from "./catalog-row-transaction";
import type {
  CatalogCommand,
  CatalogCommandAudit,
} from "./postgres-catalog-command.runner.types";

export class PostgresCatalogCommandRunner {
  constructor(private readonly pool: Pool) {}

  run<Result>(
    command: CatalogCommand<Result>,
    audit: CatalogCommandAudit<Result>,
  ): Promise<Result> {
    return withExclusiveCatalogTransaction(this.pool, async (client) => {
      const result = await command(client);

      await audit(client, result);

      return result;
    });
  }
}
