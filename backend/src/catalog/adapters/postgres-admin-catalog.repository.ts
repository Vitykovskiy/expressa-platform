import type { Pool } from "pg";
import { AvailabilityNotFoundError } from "../application/manage-availability.use-case";
import type {
  AdminCatalogCandidates,
  AdminCatalogV3Candidates,
  AvailabilityCommand,
  AvailabilityTarget,
  ServiceIntake,
  ServiceIntakeCommand,
} from "../application/admin-catalog.repository.types";
import {
  catalogAdvisoryLockKey,
  publicMenuAdvisoryLockSql,
} from "./catalog-advisory-lock.constants";
import type { AdminCatalogPorts } from "./postgres-admin-catalog.repository.types";
import {
  parseCategory,
  parseProduct,
  parseAvailabilityPriceChoice,
  parseModifierGroup,
  parseModifierOption,
  parseCategoryModifierGroup,
  parseV3PriceChoice,
} from "./catalog-candidate-row";
import {
  readBoolean,
  readNullableDate,
  readNullableString,
  readString,
} from "./catalog-row";
import type { CatalogRow } from "./catalog-row.types";

export class PostgresAdminCatalogRepository implements AdminCatalogPorts {
  constructor(private readonly pool: Pool) {}

  async findCandidates(): Promise<AdminCatalogCandidates> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      await client.query(publicMenuAdvisoryLockSql, [catalogAdvisoryLockKey]);

      const [
        settings,
        categories,
        products,
        priceChoices,
        modifierGroups,
        modifierOptions,
        categoryModifierGroups,
      ] = await Promise.all([
        client.query<CatalogRow>(
          `SELECT s.value, s.updated_by, s.updated_at, u.phone_e164, u.name
             FROM service_settings s
             LEFT JOIN users u ON u.id = s.updated_by
             WHERE s.key = 'accepts_new_orders'`,
        ),
        client.query<CatalogRow>(
          `SELECT c.id, c.name, c.description, c.sort_order, c.is_active, c.archived_at
             FROM categories c
             WHERE c.archived_at IS NULL
             ORDER BY c.sort_order`,
        ),
        client.query<CatalogRow>(
          `SELECT p.id, p.category_id, p.name, p.description, p.price, p.sort_order, p.is_active, p.is_available, p.archived_at
             FROM products p
             INNER JOIN categories c ON c.id = p.category_id
             WHERE p.archived_at IS NULL AND c.archived_at IS NULL
             ORDER BY p.category_id, p.sort_order`,
        ),
        client.query<CatalogRow>(
          `SELECT ppc.id, ppc.product_id, ppc.portion_label, ppc.price, ppc.sort_order, ppc.is_available
             FROM product_price_choices ppc
             INNER JOIN products p ON p.id = ppc.product_id
             INNER JOIN categories c ON c.id = p.category_id
             WHERE ppc.archived_at IS NULL AND p.archived_at IS NULL AND c.archived_at IS NULL
             ORDER BY ppc.product_id, ppc.sort_order`,
        ),
        client.query<CatalogRow>(
          `SELECT g.id, g.name, g.selection_type, g.min_select, g.max_select, g.is_active, g.archived_at
             FROM modifier_groups g
             WHERE g.archived_at IS NULL
             ORDER BY g.id`,
        ),
        client.query<CatalogRow>(
          `SELECT o.id, o.group_id, o.name, o.price_delta, o.sort_order, o.is_default, o.is_available, o.archived_at
             FROM modifier_options o
             INNER JOIN modifier_groups g ON g.id = o.group_id
             WHERE o.archived_at IS NULL AND g.archived_at IS NULL
             ORDER BY o.group_id, o.sort_order`,
        ),
        client.query<CatalogRow>(
          `SELECT cmg.category_id, cmg.group_id, cmg.sort_order
             FROM category_modifier_groups cmg
             INNER JOIN categories c ON c.id = cmg.category_id
             INNER JOIN modifier_groups g ON g.id = cmg.group_id
             WHERE c.archived_at IS NULL AND g.archived_at IS NULL
             ORDER BY cmg.category_id, cmg.sort_order`,
        ),
      ]);

      const candidates = {
        intake: parseStaffServiceIntake(settings.rows),
        categories: categories.rows.map(parseCategory),
        products: products.rows.map(parseProduct),
        priceChoices: priceChoices.rows.map(parseAvailabilityPriceChoice),
        modifierGroups: modifierGroups.rows.map(parseModifierGroup),
        modifierOptions: modifierOptions.rows.map(parseModifierOption),
        categoryModifierGroups: categoryModifierGroups.rows.map(
          parseCategoryModifierGroup,
        ),
      };

      await client.query("COMMIT");

      return candidates;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async findV3Candidates(): Promise<AdminCatalogV3Candidates> {
    const [
      categories,
      products,
      choices,
      modifierGroups,
      modifierOptions,
      categoryModifierGroups,
    ] = await Promise.all([
      this.pool.query<CatalogRow>(
        "SELECT id,name,description,sort_order,is_active,archived_at FROM categories WHERE archived_at IS NULL ORDER BY sort_order, id",
      ),
      this.pool.query<CatalogRow>(
        "SELECT p.id,p.category_id,p.name,p.description,p.portion_label,p.price,p.sort_order,p.is_active,p.is_available,p.archived_at FROM products p INNER JOIN categories c ON c.id=p.category_id WHERE p.archived_at IS NULL AND c.archived_at IS NULL ORDER BY p.category_id,p.sort_order,p.id",
      ),
      this.pool.query<CatalogRow>(
        "SELECT ppc.id,ppc.product_id,ppc.portion_label,ppc.price,ppc.sort_order,ppc.is_available,ppc.archived_at FROM product_price_choices ppc INNER JOIN products p ON p.id=ppc.product_id INNER JOIN categories c ON c.id=p.category_id WHERE ppc.archived_at IS NULL AND p.archived_at IS NULL AND c.archived_at IS NULL ORDER BY ppc.product_id,ppc.sort_order,ppc.id",
      ),
      this.pool.query<CatalogRow>(
        "SELECT id,name,selection_type,min_select,max_select,is_active,archived_at FROM modifier_groups WHERE archived_at IS NULL ORDER BY id",
      ),
      this.pool.query<CatalogRow>(
        "SELECT o.id,o.group_id,o.name,o.price_delta,o.sort_order,o.is_default,o.is_available,o.archived_at FROM modifier_options o INNER JOIN modifier_groups g ON g.id=o.group_id WHERE o.archived_at IS NULL AND g.archived_at IS NULL ORDER BY o.group_id,o.sort_order,o.id",
      ),
      this.pool.query<CatalogRow>(
        "SELECT cmg.category_id,cmg.group_id,cmg.sort_order FROM category_modifier_groups cmg INNER JOIN categories c ON c.id=cmg.category_id INNER JOIN modifier_groups g ON g.id=cmg.group_id WHERE c.archived_at IS NULL AND g.archived_at IS NULL ORDER BY cmg.category_id,cmg.sort_order",
      ),
    ]);

    return {
      categories: categories.rows.map(parseCategory),
      products: products.rows.map((row) => ({
        ...parseProduct(row),
        portionLabel: readNullableString(row, "portion_label"),
      })),
      priceChoices: choices.rows.map(parseV3PriceChoice),
      modifierGroups: modifierGroups.rows.map(parseModifierGroup),
      modifierOptions: modifierOptions.rows.map(parseModifierOption),
      categoryModifierGroups: categoryModifierGroups.rows.map(
        parseCategoryModifierGroup,
      ),
    };
  }

  async updateAvailability(
    command: AvailabilityCommand,
  ): Promise<AvailabilityTarget> {
    const client = await this.pool.connect();
    let table = "modifier_options";

    if (command.type === "product") {
      table = "products";
    } else if (command.type === "price_choice") {
      table = "product_price_choices";
    }

    const entityType =
      command.type === "modifier" ? "modifier_option" : command.type;

    try {
      await client.query("BEGIN");
      await client.query(publicMenuAdvisoryLockSql, [catalogAdvisoryLockKey]);
      const before = await client.query<CatalogRow>(
        `SELECT id, is_available FROM ${table} WHERE id = $1 AND archived_at IS NULL`,
        [command.id],
      );

      if (before.rows.length !== 1) {
        throw new AvailabilityNotFoundError();
      }

      const after = await client.query<CatalogRow>(
        `UPDATE ${table} SET is_available = $2 WHERE id = $1 AND archived_at IS NULL RETURNING id, is_available`,
        [command.id, command.isAvailable],
      );
      const target = parseAvailabilityTarget(command.type, after.rows);

      await client.query(
        `INSERT INTO audit_events (actor_id, entity_type, entity_id, action, before_state, after_state, request_id)
         VALUES ($1, $2, $3, 'AVAILABILITY_UPDATED', $4::jsonb, $5::jsonb, $6)`,
        [
          command.actorId,
          entityType,
          command.id,
          JSON.stringify(parseAvailabilityTarget(command.type, before.rows)),
          JSON.stringify(target),
          command.requestId,
        ],
      );
      await client.query("COMMIT");

      return target;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async updateServiceIntake(
    command: ServiceIntakeCommand,
  ): Promise<ServiceIntake> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      await client.query(publicMenuAdvisoryLockSql, [catalogAdvisoryLockKey]);
      const before = await client.query<CatalogRow>(
        `SELECT id, value, updated_by, updated_at
         FROM service_settings WHERE key = 'accepts_new_orders'`,
      );

      if (before.rows.length !== 1) {
        throw new Error(
          "Invalid PostgreSQL service setting: accepts_new_orders",
        );
      }

      const row = before.rows[0]!;
      const after = await client.query<CatalogRow>(
        `WITH updated AS (
           UPDATE service_settings
           SET value = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
           WHERE key = 'accepts_new_orders'
           RETURNING id, value, updated_by, updated_at
         )
         SELECT updated.value, updated.updated_by, updated.updated_at,
                users.phone_e164, users.name
         FROM updated
         LEFT JOIN users ON users.id = updated.updated_by`,
        [command.acceptsNewOrders, command.actorId],
      );
      const { updatedByName, ...intake } = parseStaffServiceIntake(after.rows);

      await client.query(
        `INSERT INTO audit_events (actor_id, entity_type, entity_id, action, before_state, after_state, request_id)
         VALUES ($1, 'service_setting', $2, 'SERVICE_INTAKE_UPDATED', $3::jsonb, $4::jsonb, $5)`,
        [
          command.actorId,
          readString(row, "id"),
          JSON.stringify(parseServiceIntake(before.rows)),
          JSON.stringify(intake),
          command.requestId,
        ],
      );
      await client.query("COMMIT");

      return { ...intake, updatedByName };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

function parseServiceIntake(rows: CatalogRow[]) {
  if (rows.length !== 1) {
    throw new Error("Invalid PostgreSQL service setting: accepts_new_orders");
  }

  const row = rows[0]!;

  return {
    acceptsNewOrders: readBoolean(row, "value"),
    updatedBy: readNullableString(row, "updated_by"),
    updatedAt: readNullableDate(row, "updated_at"),
  };
}

function parseStaffServiceIntake(rows: CatalogRow[]): ServiceIntake {
  const intake = parseServiceIntake(rows);
  const row = rows[0]!;
  const actorName = readNullableString(row, "name")?.trim();
  const actorPhone = readNullableString(row, "phone_e164");
  const updatedByName =
    actorName && actorName !== actorPhone && actorName !== intake.updatedBy
      ? actorName
      : null;

  return { ...intake, updatedByName };
}

function parseAvailabilityTarget(
  type: AvailabilityTarget["type"],
  rows: CatalogRow[],
): AvailabilityTarget {
  if (rows.length !== 1) {
    throw new Error("Invalid PostgreSQL availability update");
  }

  const row = rows[0]!;

  return {
    type,
    id: readString(row, "id"),
    isAvailable: readBoolean(row, "is_available"),
  };
}
