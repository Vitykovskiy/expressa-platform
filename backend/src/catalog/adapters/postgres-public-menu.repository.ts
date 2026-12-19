import type { Pool } from "pg";
import type {
  PublicMenuRepository,
  PublicMenuV3Candidates,
} from "../application/public-menu.repository.types";
import { acceptsNewOrdersSettingKey } from "../domain/catalog.constants";
import {
  parseCategory,
  parseModifierGroup,
  parseModifierOption,
  parseCategoryModifierGroup,
  parseV3PriceChoice,
  parseV3Product,
} from "./catalog-candidate-row";
import { readCatalogSnapshot } from "./catalog-row-transaction";
import { readProductImage } from "./read-product-image";
import type { CatalogRow } from "./catalog-row.types";

export class PostgresPublicMenuRepository implements PublicMenuRepository {
  constructor(private readonly pool: Pool) {}

  findImage(imageId: string): Promise<Buffer | null> {
    return readProductImage(this.pool, imageId, "public");
  }

  async findV3Candidates(): Promise<PublicMenuV3Candidates> {
    return readCatalogSnapshot(this.pool, async (client) => {
      const [
        settings,
        categories,
        products,
        choices,
        modifierGroups,
        modifierOptions,
        categoryModifierGroups,
      ] = await Promise.all([
        client.query<CatalogRow>(
          "SELECT value FROM service_settings WHERE key = $1",
          [acceptsNewOrdersSettingKey],
        ),
        client.query<CatalogRow>(
          "SELECT id, name, description, sort_order, is_active, archived_at FROM categories ORDER BY sort_order",
        ),
        client.query<CatalogRow>(
          `SELECT p.id, p.category_id, p.name, p.description, p.portion_label, p.price,
                  p.sort_order, p.is_active, p.is_available, p.archived_at, i.id AS image_id
             FROM products p LEFT JOIN product_images i ON i.product_id = p.id
             ORDER BY p.sort_order`,
        ),
        client.query<CatalogRow>(
          "SELECT id, product_id, portion_label, price, sort_order, is_available, archived_at FROM product_price_choices ORDER BY product_id, sort_order",
        ),
        client.query<CatalogRow>(
          "SELECT id, name, display_mode, selection_type, min_select, max_select, is_active, archived_at FROM modifier_groups",
        ),
        client.query<CatalogRow>(
          "SELECT id, group_id, name, price_delta, sort_order, is_default, is_available, archived_at FROM modifier_options ORDER BY sort_order, id",
        ),
        client.query<CatalogRow>(
          "SELECT category_id, group_id, sort_order FROM category_modifier_groups ORDER BY sort_order",
        ),
      ]);

      return {
        acceptsNewOrders: readAcceptsNewOrders(settings.rows),
        categories: categories.rows.map(parseCategory),
        products: products.rows.map(parseV3Product),
        modifierGroups: modifierGroups.rows.map(parseModifierGroup),
        modifierOptions: modifierOptions.rows.map(parseModifierOption),
        categoryModifierGroups: categoryModifierGroups.rows.map(
          parseCategoryModifierGroup,
        ),
        priceChoices: choices.rows.map(parseV3PriceChoice),
      };
    });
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
