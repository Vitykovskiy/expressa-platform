import type { Pool } from "pg";
import type {
  PublicMenuRepository,
  PublicMenuV3Candidates,
} from "../application/public-menu.repository.types";
import { acceptsNewOrdersSettingKey } from "../domain/catalog.constants";
import {
  parseCategory,
  parseProduct,
  parseModifierGroup,
  parseModifierOption,
  parseCategoryModifierGroup,
  parseV3PriceChoice,
} from "./catalog-candidate-row";
import { readNullableString } from "./catalog-row";
import type { CatalogRow } from "./catalog-row.types";

export class PostgresPublicMenuRepository implements PublicMenuRepository {
  constructor(private readonly pool: Pool) {}

  async findV3Candidates(): Promise<PublicMenuV3Candidates> {
    const [
      settings,
      categories,
      products,
      choices,
      modifierGroups,
      modifierOptions,
      categoryModifierGroups,
    ] = await Promise.all([
      this.pool.query<CatalogRow>(
        "SELECT value FROM service_settings WHERE key = $1",
        [acceptsNewOrdersSettingKey],
      ),
      this.pool.query<CatalogRow>(
        "SELECT id, name, description, sort_order, is_active, archived_at FROM categories ORDER BY sort_order",
      ),
      this.pool.query<CatalogRow>(
        "SELECT id, category_id, name, description, portion_label, price, sort_order, is_active, is_available, archived_at FROM products ORDER BY sort_order",
      ),
      this.pool.query<CatalogRow>(
        "SELECT id, product_id, portion_label, price, sort_order, is_available, archived_at FROM product_price_choices ORDER BY product_id, sort_order",
      ),
      this.pool.query<CatalogRow>(
        "SELECT id, name, selection_type, min_select, max_select, is_active, archived_at FROM modifier_groups",
      ),
      this.pool.query<CatalogRow>(
        "SELECT id, group_id, name, price_delta, sort_order, is_default, is_available, archived_at FROM modifier_options ORDER BY sort_order, id",
      ),
      this.pool.query<CatalogRow>(
        "SELECT category_id, group_id, sort_order FROM category_modifier_groups ORDER BY sort_order",
      ),
    ]);

    return {
      acceptsNewOrders: readAcceptsNewOrders(settings.rows),
      categories: categories.rows.map(parseCategory),
      products: products.rows.map((row) => ({
        ...parseProduct(row),
        portionLabel:
          row.portion_label === undefined
            ? null
            : readNullableString(row, "portion_label"),
      })),
      modifierGroups: modifierGroups.rows.map(parseModifierGroup),
      modifierOptions: modifierOptions.rows.map(parseModifierOption),
      categoryModifierGroups: categoryModifierGroups.rows.map(
        parseCategoryModifierGroup,
      ),
      priceChoices: choices.rows.map(parseV3PriceChoice),
    };
  }
}

function readAcceptsNewOrders(rows: CatalogRow[]): boolean {
  if (rows.length !== 1) {
    throw new Error("Invalid PostgreSQL service setting: accepts_new_orders");
  }

  const value = rows[0]!["value"];

  if (typeof value !== "boolean") {
    throw new Error("Invalid PostgreSQL service setting: accepts_new_orders");
  }

  return value;
}
