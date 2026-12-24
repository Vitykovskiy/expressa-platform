import { readSections } from "./option-sections";
import { readNullableString } from "./catalog-row";
import type { PoolClient } from "pg";
import type {
  ModifierAuditEvent,
  ModifiersRepository,
  ModifiersUnitOfWork,
} from "../application/modifiers.repository.types";
import { isNonNegativeInt32 } from "../domain/catalog-integer";
import type {
  AdminModifierGroup,
  AdminModifierOption,
  ModifierGroupDetails,
  ModifierOptionDetails,
  ModifierOptionInput,
} from "../domain/modifier-admin.policy.types";
import type { PostgresCatalogCommandRunner } from "./postgres-catalog-command.runner";
import {
  invalidCatalogRowField,
  readModifierDisplayMode,
  readBoolean,
  readNullableDate,
  readString,
} from "./catalog-row";
import type { CatalogRow } from "./catalog-row.types";

export class PostgresModifiersRepository implements ModifiersUnitOfWork {
  constructor(private readonly runner: PostgresCatalogCommandRunner) {}
  async run<Result>(
    command: (repository: ModifiersRepository) => Promise<Result>,
    audit: (repository: ModifiersRepository, result: Result) => Promise<void>,
  ): Promise<Result> {
    return this.runner.run(
      (client) => command(new PostgresModifiersTransactionRepository(client)),
      (client, result) =>
        audit(new PostgresModifiersTransactionRepository(client), result),
    );
  }
}
class PostgresModifiersTransactionRepository implements ModifiersRepository {
  constructor(private readonly client: PoolClient) {}
  async findGroupById(id: string): Promise<AdminModifierGroup | null> {
    return (await this.findGroups("WHERE id = $1", [id]))[0] ?? null;
  }
  async findOptionById(id: string): Promise<AdminModifierOption | null> {
    return (await this.findOptions("WHERE id = $1", [id]))[0] ?? null;
  }
  async createGroup(
    details: ModifierGroupDetails,
    options: readonly ModifierOptionInput[],
  ): Promise<AdminModifierGroup> {
    const result = await this.client.query<CatalogRow>(
      "INSERT INTO modifier_groups (name, selection_type, min_select, max_select, is_active, display_mode, sections) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) RETURNING id",
      [
        details.name,
        details.selectionType,
        details.minSelect,
        details.maxSelect,
        details.isActive,
        details.displayMode,
        JSON.stringify(details.sections ?? null),
      ],
    );
    const id = requiredId(result.rows[0]);

    await this.syncOptions(id, options);

    return requiredGroup(await this.findGroupById(id));
  }
  async updateGroup(
    id: string,
    details: ModifierGroupDetails,
    options: readonly ModifierOptionInput[],
  ): Promise<AdminModifierGroup> {
    await this.client.query(
      "UPDATE modifier_groups SET name = $2, selection_type = $3, min_select = $4, max_select = $5, is_active = $6, display_mode = $7, sections = $8::jsonb WHERE id = $1 AND archived_at IS NULL",
      [
        id,
        details.name,
        details.selectionType,
        details.minSelect,
        details.maxSelect,
        details.isActive,
        details.displayMode,
        JSON.stringify(details.sections ?? null),
      ],
    );
    await this.syncOptions(id, options);

    return requiredGroup(await this.findGroupById(id));
  }
  async archiveGroup(id: string): Promise<AdminModifierGroup> {
    const result = await this.client.query<CatalogRow>(
      "UPDATE modifier_groups SET archived_at = CURRENT_TIMESTAMP WHERE id = $1 AND archived_at IS NULL RETURNING id",
      [id],
    );

    return requiredGroup(await this.findGroupById(requiredId(result.rows[0])));
  }
  async writeAudit(event: ModifierAuditEvent): Promise<void> {
    await this.client.query(
      `INSERT INTO audit_events (actor_id, entity_type, entity_id, action, before_state, after_state, request_id) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)`,
      [
        event.actorId,
        event.entityType,
        event.entityId,
        event.action,
        JSON.stringify(event.before),
        JSON.stringify(event.after),
        event.requestId,
      ],
    );
  }
  private async findGroups(
    where: string,
    values: unknown[],
  ): Promise<AdminModifierGroup[]> {
    const result = await this.client.query<CatalogRow>(
      `SELECT id, sections, name, display_mode, selection_type, min_select, max_select, is_active, archived_at FROM modifier_groups ${where} ORDER BY id`,
      values,
    );
    const groups = result.rows.map(parseGroup);

    if (groups.length === 0) {
      return [];
    }

    const options = await this.findOptions(
      "WHERE group_id = ANY($1::uuid[]) AND archived_at IS NULL",
      [groups.map((group) => group.id)],
    );

    return groups.map((group) => ({
      ...group,
      options: options.filter((option) => option.groupId === group.id),
    }));
  }
  private async findOptions(
    where: string,
    values: unknown[],
  ): Promise<AdminModifierOption[]> {
    const result = await this.client.query<CatalogRow>(
      `SELECT id, group_id, section_id, inherits_price, name, price_delta, sort_order, is_default, is_available, archived_at FROM modifier_options ${where} ORDER BY sort_order, id`,
      values,
    );

    return result.rows.map(parseOption);
  }

  private async createOption(
    groupId: string,
    details: ModifierOptionDetails,
  ): Promise<void> {
    const result = await this.client.query<CatalogRow>(
      "INSERT INTO modifier_options (group_id, name, price_delta, sort_order, is_default, is_available, section_id, inherits_price) VALUES ($1, $2, $3, $4, $5, $6,$7,$8) RETURNING id",
      [
        groupId,
        details.name,
        details.priceDelta,
        details.sortOrder,
        details.isDefault,
        details.isAvailable,
        details.sectionId ?? null,
        details.inheritsPrice ?? false,
      ],
    );

    const option = await this.findOptionById(requiredId(result.rows[0]));

    if (option === null) {
      throw new Error("Modifier command returned no row");
    }
  }

  private async syncOptions(
    groupId: string,
    options: readonly ModifierOptionInput[],
  ): Promise<void> {
    await this.client.query(
      "UPDATE modifier_options SET archived_at = CURRENT_TIMESTAMP WHERE group_id = $1 AND archived_at IS NULL",
      [groupId],
    );
    for (const option of options) {
      if (option.id === undefined) {
        await this.createOption(groupId, option);
      } else {
        await this.client.query(
          "UPDATE modifier_options SET name = $3, price_delta = $4, sort_order = $5, is_default = $6, is_available = $7, section_id=$8,inherits_price=$9, archived_at = NULL WHERE id = $1 AND group_id = $2",
          [
            option.id,
            groupId,
            option.name,
            option.priceDelta,
            option.sortOrder,
            option.isDefault,
            option.isAvailable,
            option.sectionId ?? null,
            option.inheritsPrice ?? false,
          ],
        );
      }
    }
  }
}

function requiredId(row: CatalogRow | undefined): string {
  if (row === undefined) {
    throw new Error("Modifier command returned no row");
  }

  return readUuid(row, "id");
}

function requiredGroup(value: AdminModifierGroup | null): AdminModifierGroup {
  if (value === null) {
    throw new Error("Modifier command returned no row");
  }

  return value;
}

function parseGroup(row: CatalogRow): AdminModifierGroup {
  const selectionType = readString(row, "selection_type");
  const minSelect = readNonNegativeInteger(row, "min_select");
  const maxSelect = readNonNegativeInteger(row, "max_select");

  if (selectionType !== "single" && selectionType !== "multiple") {
    throw invalidCatalogRowField("selection_type");
  }

  if (
    maxSelect < minSelect ||
    (selectionType === "single" && maxSelect !== 1)
  ) {
    throw invalidCatalogRowField("modifier group invariant");
  }

  return {
    id: readUuid(row, "id"),
    name: readNonBlankString(row, "name"),
    displayMode: readModifierDisplayMode(row),
    sections: readSections(row),
    selectionType,
    minSelect,
    maxSelect,
    isActive: readBoolean(row, "is_active"),
    archivedAt: readNullableDate(row, "archived_at"),
    options: [],
  };
}

function parseOption(row: CatalogRow): AdminModifierOption {
  return {
    id: readUuid(row, "id"),
    groupId: readUuid(row, "group_id"),
    sectionId: readNullableString(row, "section_id"),
    inheritsPrice: readBoolean(row, "inherits_price"),
    name: readNonBlankString(row, "name"),
    priceDelta: readNonNegativeInteger(row, "price_delta"),
    sortOrder: readNonNegativeInteger(row, "sort_order"),
    isDefault: readBoolean(row, "is_default"),
    isAvailable: readBoolean(row, "is_available"),
    archivedAt: readNullableDate(row, "archived_at"),
  };
}

function readNonBlankString(row: CatalogRow, key: string): string {
  const value = readString(row, key);

  if (value.trim() === "") {
    throw invalidCatalogRowField(key);
  }

  return value;
}

function readUuid(row: CatalogRow, key: string): string {
  const value = readString(row, key);

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw invalidCatalogRowField(key);
  }

  return value;
}

function readNonNegativeInteger(row: CatalogRow, key: string): number {
  const value = row[key];

  if (!isNonNegativeInt32(value)) {
    throw invalidCatalogRowField(key);
  }

  return value;
}
