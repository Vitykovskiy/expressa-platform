import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool, type PoolClient } from "pg";
import { imageSeedRevision } from "./seed-images.constants";
import { readSeedImages } from "./seed-images";
import { withExclusiveCatalogTransaction } from "../src/catalog/adapters/catalog-row-transaction";
import { normalizeModifierDefaults } from "../src/catalog/domain/modifier-option-defaults";
import { getBootstrapAdministrators } from "../src/platform/config/environment";
import { observePostgresIdleErrors } from "../src/platform/database/postgres-pool-errors";
import { validateDisposableDatabaseEnvironment } from "./disposable-database-environment";
import {
  catalogSeed,
  categoryModifierGroupUpsertSql,
  categoryUpsertSql,
  modifierGroupUpsertSql,
  modifierOptionUpsertSql,
  productUpsertSql,
  productPriceChoiceUpsertSql,
  operatingSettingsSeed,
  operatingSettingsInsertSql,
} from "./seed.constants";
import { upsertOperationsAccount } from "./upsert-operations-account";

async function seedCatalog(client: PoolClient): Promise<void> {
  for (const category of catalogSeed.categories) {
    await client.query(categoryUpsertSql, [
      category.id,
      category.name,
      category.description,
      category.sortOrder,
      category.isActive,
    ]);
  }

  for (const modifierGroup of catalogSeed.modifierGroups) {
    await client.query(modifierGroupUpsertSql, [
      modifierGroup.id,
      modifierGroup.name,
      modifierGroup.selectionType,
      modifierGroup.minSelect,
      modifierGroup.maxSelect,
      modifierGroup.isActive,
      modifierGroup.displayMode ?? "buttons",
      modifierGroup.sections ? JSON.stringify(modifierGroup.sections) : null,
    ]);
  }

  for (const product of catalogSeed.products) {
    await client.query(productUpsertSql, [
      product.id,
      product.categoryId,
      product.name,
      product.description,
      product.portionLabel ?? null,
      product.price,
      product.sortOrder,
      product.isActive,
      product.isAvailable,
    ]);
  }

  await client.query("SELECT set_config('expressa.target', $1, true)", [
    process.env.NODE_ENV,
  ]);
  await client.query(
    await readFile(join("migrations", imageSeedRevision), "utf8"),
    await readSeedImages(),
  );

  for (const priceChoice of catalogSeed.productPriceChoices) {
    await client.query(productPriceChoiceUpsertSql, [
      priceChoice.id,
      priceChoice.productId,
      priceChoice.portionLabel,
      priceChoice.price,
      priceChoice.sortOrder,
      priceChoice.isAvailable,
    ]);
  }

  for (const group of catalogSeed.modifierGroups) {
    const source = catalogSeed.modifierOptions.filter(
      (option) => option.groupId === group.id,
    );
    const options = group.sections ? source : normalizeModifierDefaults(source);

    for (const modifierOption of options) {
      await client.query(modifierOptionUpsertSql, [
        modifierOption.id,
        modifierOption.groupId,
        modifierOption.name,
        modifierOption.priceDelta,
        modifierOption.sortOrder,
        modifierOption.isDefault,
        modifierOption.isAvailable,
        modifierOption.sectionId ?? null,
      ]);
    }
  }

  for (const link of catalogSeed.productModifierGroups) {
    await client.query(
      "INSERT INTO product_modifier_groups (product_id, group_id, sort_order) VALUES ($1, $2, $3) ON CONFLICT (product_id, group_id) DO UPDATE SET sort_order = EXCLUDED.sort_order",
      [link.productId, link.groupId, link.sortOrder],
    );
  }

  for (const categoryModifierGroup of catalogSeed.categoryModifierGroups) {
    await client.query(categoryModifierGroupUpsertSql, [
      categoryModifierGroup.categoryId,
      categoryModifierGroup.groupId,
      categoryModifierGroup.sortOrder,
    ]);
  }
}

async function main(): Promise<void> {
  validateDisposableDatabaseEnvironment(process.env, "Standalone seed");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  observePostgresIdleErrors(pool, (event) => console.error("seed:", event));

  try {
    const history = await pool.query<{ persistent: boolean }>(
      "SELECT to_regclass('public.schema_migrations') IS NOT NULL AS persistent",
    );

    if (history.rows[0]?.persistent) {
      throw new Error("Standalone seed cannot modify a versioned database");
    }

    await pool
      .query(
        `SELECT table_name FROM information_schema.tables
       WHERE table_schema = current_schema()
         AND table_name = ANY($1::text[])`,
        [
          [
            "users",
            "customers",
            "employees",
            "categories",
            "products",
            "product_images",
            "product_price_choices",
            "orders",
            "service_operating_settings",
          ],
        ],
      )
      .then((result) => {
        if (result.rowCount !== 9) {
          throw new Error("Database schema is not initialized.");
        }
      });
    await pool.query(operatingSettingsInsertSql, [
      JSON.stringify(
        Array.from({ length: 7 }, () => ({
          opensAt: operatingSettingsSeed.opensAt,
          closesAt: operatingSettingsSeed.closesAt,
        })),
      ),
      operatingSettingsSeed.slotCapacity,
    ]);
    for (const { phone, name } of getBootstrapAdministrators(process.env)) {
      await upsertOperationsAccount(pool, phone, "administrator", name);
    }

    await withExclusiveCatalogTransaction(pool, seedCatalog);
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : undefined;

  switch (message) {
    case "Standalone seed requires a disposable local or test database":
    case "Standalone seed cannot modify a versioned database":
    case "Database schema is not initialized.":
      console.error(message);
      break;
    default:
      console.error("Database seed failed");
  }

  process.exitCode = 1;
});
