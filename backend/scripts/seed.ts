import { Pool } from "pg";
import { normalizeModifierDefaults } from "../src/catalog/domain/modifier-option-defaults";
import {
  getBootstrapAdministrators,
  validateEnvironment,
} from "../src/platform/config/environment";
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

async function seedCatalog(pool: Pool, seed = catalogSeed): Promise<void> {
  for (const category of seed.categories) {
    await pool.query(categoryUpsertSql, [
      category.id,
      category.name,
      category.description,
      category.sortOrder,
      category.isActive,
    ]);
  }

  for (const modifierGroup of seed.modifierGroups) {
    await pool.query(modifierGroupUpsertSql, [
      modifierGroup.id,
      modifierGroup.name,
      modifierGroup.selectionType,
      modifierGroup.minSelect,
      modifierGroup.maxSelect,
      modifierGroup.isActive,
    ]);
  }

  for (const product of seed.products) {
    await pool.query(productUpsertSql, [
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

  for (const priceChoice of seed.productPriceChoices) {
    await pool.query(productPriceChoiceUpsertSql, [
      priceChoice.id,
      priceChoice.productId,
      priceChoice.portionLabel,
      priceChoice.price,
      priceChoice.sortOrder,
      priceChoice.isAvailable,
    ]);
  }

  for (const group of seed.modifierGroups) {
    const options = normalizeModifierDefaults(
      seed.modifierOptions.filter((option) => option.groupId === group.id),
    );

    for (const modifierOption of options) {
      await pool.query(modifierOptionUpsertSql, [
        modifierOption.id,
        modifierOption.groupId,
        modifierOption.name,
        modifierOption.priceDelta,
        modifierOption.sortOrder,
        modifierOption.isDefault,
        modifierOption.isAvailable,
      ]);
    }
  }

  for (const categoryModifierGroup of seed.categoryModifierGroups) {
    await pool.query(categoryModifierGroupUpsertSql, [
      categoryModifierGroup.categoryId,
      categoryModifierGroup.groupId,
      categoryModifierGroup.sortOrder,
    ]);
  }
}

async function main(): Promise<void> {
  validateEnvironment(process.env);
  if (!["local", "test"].includes(process.env.NODE_ENV ?? "")) {
    throw new Error(
      "Standalone seed requires a disposable local or test database",
    );
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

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
            "product_price_choices",
            "orders",
            "service_operating_settings",
          ],
        ],
      )
      .then((result) => {
        if (result.rowCount !== 8) {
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

    await seedCatalog(pool);
  } finally {
    await pool.end();
  }
}

void main();
