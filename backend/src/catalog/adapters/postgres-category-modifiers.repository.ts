import type { PoolClient } from "pg";
import type {
  CategoryModifierGroup,
  CategoryModifierGroupsAuditEvent,
  CategoryModifiersRepository,
  CategoryModifiersUnitOfWork,
} from "../application/category-modifiers.repository.types";
import type { PostgresCatalogCommandRunner } from "./postgres-catalog-command.runner";
import { parseCategoryModifierGroup } from "./catalog-candidate-row";
import { readString } from "./catalog-row";
import type { CatalogRow } from "./catalog-row.types";

export class PostgresCategoryModifiersRepository implements CategoryModifiersUnitOfWork {
  constructor(private readonly runner: PostgresCatalogCommandRunner) {}

  async run<Result>(
    command: (repository: CategoryModifiersRepository) => Promise<Result>,
    audit: (
      repository: CategoryModifiersRepository,
      result: Result,
    ) => Promise<void>,
  ): Promise<Result> {
    return this.runner.run(
      (client) =>
        command(new PostgresCategoryModifiersTransactionRepository(client)),
      (client, result) =>
        audit(
          new PostgresCategoryModifiersTransactionRepository(client),
          result,
        ),
    );
  }
}

export class PostgresCategoryModifiersTransactionRepository implements CategoryModifiersRepository {
  constructor(private readonly client: PoolClient) {}

  async categoryExists(categoryId: string): Promise<boolean> {
    const result = await this.client.query<CatalogRow>(
      "SELECT id FROM categories WHERE id = $1 AND archived_at IS NULL",
      [categoryId],
    );

    return result.rows.length === 1;
  }

  async findCurrentModifierGroupIds(
    groupIds: readonly string[],
  ): Promise<readonly string[]> {
    if (groupIds.length === 0) {
      return [];
    }

    const result = await this.client.query<CatalogRow>(
      `SELECT id FROM modifier_groups
       WHERE id = ANY($1::uuid[]) AND archived_at IS NULL`,
      [groupIds],
    );

    return result.rows.map((row) => readString(row, "id"));
  }

  async findByCategoryId(
    categoryId: string,
  ): Promise<readonly CategoryModifierGroup[]> {
    const result = await this.client.query<CatalogRow>(
      `SELECT category_id, group_id, sort_order FROM category_modifier_groups
       WHERE category_id = $1 ORDER BY sort_order, group_id`,
      [categoryId],
    );

    return result.rows.map(parseCategoryModifierGroup);
  }

  async replace(
    categoryId: string,
    groupIds: readonly string[],
  ): Promise<readonly CategoryModifierGroup[]> {
    await this.client.query(
      "DELETE FROM category_modifier_groups WHERE category_id = $1",
      [categoryId],
    );
    if (groupIds.length === 0) {
      return [];
    }

    const result = await this.client.query<CatalogRow>(
      `INSERT INTO category_modifier_groups (category_id, group_id, sort_order)
       SELECT $1, group_id, sort_order - 1
       FROM unnest($2::uuid[]) WITH ORDINALITY AS ordered(group_id, sort_order)
       RETURNING category_id, group_id, sort_order`,
      [categoryId, groupIds],
    );

    return result.rows
      .map(parseCategoryModifierGroup)
      .toSorted((left, right) => left.sortOrder - right.sortOrder);
  }

  async writeAudit(event: CategoryModifierGroupsAuditEvent): Promise<void> {
    await this.client.query(
      `INSERT INTO audit_events (actor_id, entity_type, entity_id, action, before_state, after_state, request_id)
       VALUES ($1, 'category_modifier_groups', $2, 'CATEGORY_MODIFIER_GROUPS_REPLACED', $3::jsonb, $4::jsonb, $5)`,
      [
        event.actorId,
        event.categoryId,
        JSON.stringify(event.before),
        JSON.stringify(event.after),
        event.requestId,
      ],
    );
  }
}
