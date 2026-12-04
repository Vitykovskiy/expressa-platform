import type { CatalogSeed, ProductPriceChoiceSeed } from "./seed.types";

export const operatingSettingsSeed = {
  opensAt: "09:00",
  closesAt: "20:00",
  slotCapacity: 5,
} as const;

export const operatingSettingsInsertSql = `
  INSERT INTO service_operating_settings (id, weekly_hours, slot_capacity)
  VALUES (1, $1::jsonb, $2)
  ON CONFLICT (id) DO NOTHING
`;

const coffeeCategoryId = "00000000-0000-4000-8000-000000000001";
const bakeryCategoryId = "00000000-0000-4000-8000-000000000002";
const cappuccinoId = "00000000-0000-4000-8000-000000000010";
const espressoId = "00000000-0000-4000-8000-000000000020";
const croissantId = "00000000-0000-4000-8000-000000000030";
const unavailableDessertId = "00000000-0000-4000-8000-000000000040";
const unpublishedDrinkId = "00000000-0000-4000-8000-000000000050";
const milkGroupId = "00000000-0000-4000-8000-000000000100";
const cappuccinoPriceChoices: readonly ProductPriceChoiceSeed[] = [
  {
    id: "00000000-0000-4000-8000-000000000011",
    productId: cappuccinoId,
    portionLabel: "S",
    price: 280,
    sortOrder: 10,
    isAvailable: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000012",
    productId: cappuccinoId,
    portionLabel: "M",
    price: 320,
    sortOrder: 20,
    isAvailable: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000013",
    productId: cappuccinoId,
    portionLabel: "L",
    price: 360,
    sortOrder: 30,
    isAvailable: true,
  },
];

export const catalogSeed: CatalogSeed = {
  categories: [
    {
      id: coffeeCategoryId,
      name: "Кофе",
      description: "Кофейные напитки.",
      sortOrder: 10,
      isActive: true,
    },
    {
      id: bakeryCategoryId,
      name: "Выпечка",
      description: "Свежая выпечка.",
      sortOrder: 20,
      isActive: true,
    },
  ],
  products: [
    {
      id: cappuccinoId,
      categoryId: coffeeCategoryId,
      name: "Капучино",
      description: "Эспрессо с молочной пеной.",
      price: null,
      sortOrder: 10,
      isActive: true,
      isAvailable: true,
    },
    {
      id: espressoId,
      categoryId: coffeeCategoryId,
      name: "Эспрессо",
      description: "Классический двойной эспрессо.",
      price: 200,
      sortOrder: 20,
      isActive: true,
      isAvailable: true,
    },
    {
      id: croissantId,
      categoryId: bakeryCategoryId,
      name: "Круассан",
      description: "Слоёный круассан из масляного теста.",
      price: 220,
      sortOrder: 10,
      isActive: true,
      isAvailable: true,
    },
    {
      id: unavailableDessertId,
      categoryId: bakeryCategoryId,
      name: "Чизкейк",
      description: "Десерт временно недоступен.",
      price: 280,
      sortOrder: 20,
      isActive: true,
      isAvailable: false,
    },
    {
      id: unpublishedDrinkId,
      categoryId: coffeeCategoryId,
      name: "Тестовый напиток",
      description: "Непубликуемый кандидат без размеров.",
      price: null,
      sortOrder: 30,
      isActive: false,
      isAvailable: true,
    },
  ],
  productPriceChoices: cappuccinoPriceChoices,
  modifierGroups: [
    {
      id: milkGroupId,
      name: "Молоко",
      selectionType: "single",
      minSelect: 1,
      maxSelect: 1,
      isActive: true,
    },
  ],
  modifierOptions: [
    {
      id: "00000000-0000-4000-8000-000000000101",
      groupId: milkGroupId,
      name: "Обычное молоко",
      priceDelta: 0,
      sortOrder: 10,
      isDefault: true,
      isAvailable: true,
    },
    {
      id: "00000000-0000-4000-8000-000000000102",
      groupId: milkGroupId,
      name: "Овсяное молоко",
      priceDelta: 80,
      sortOrder: 20,
      isDefault: false,
      isAvailable: true,
    },
  ],
  categoryModifierGroups: [
    {
      categoryId: coffeeCategoryId,
      groupId: milkGroupId,
      sortOrder: 10,
    },
  ],
};

export const categoryUpsertSql = `
  INSERT INTO categories (id, name, description, sort_order, is_active, archived_at)
  VALUES ($1, $2, $3, $4, $5, NULL)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active,
    archived_at = NULL
`;

export const productUpsertSql = `
  INSERT INTO products (
    id, category_id, name, description, portion_label, price, sort_order, is_active, is_available, archived_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL)
  ON CONFLICT (id) DO UPDATE SET
    category_id = EXCLUDED.category_id,
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    portion_label = EXCLUDED.portion_label,
    price = EXCLUDED.price,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active,
    is_available = EXCLUDED.is_available,
    archived_at = NULL
`;

export const productPriceChoiceUpsertSql = `
  INSERT INTO product_price_choices (
    id, product_id, portion_label, price, sort_order, is_available, archived_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, NULL)
  ON CONFLICT (id) DO UPDATE SET
    product_id = EXCLUDED.product_id,
    portion_label = EXCLUDED.portion_label,
    price = EXCLUDED.price,
    sort_order = EXCLUDED.sort_order,
    is_available = EXCLUDED.is_available,
    archived_at = NULL
`;

export const modifierGroupUpsertSql = `
  INSERT INTO modifier_groups (id, name, selection_type, min_select, max_select, is_active, archived_at)
  VALUES ($1, $2, $3, $4, $5, $6, NULL)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    selection_type = EXCLUDED.selection_type,
    min_select = EXCLUDED.min_select,
    max_select = EXCLUDED.max_select,
    is_active = EXCLUDED.is_active,
    archived_at = NULL
`;

export const modifierOptionUpsertSql = `
  INSERT INTO modifier_options (
    id, group_id, name, price_delta, sort_order, is_default, is_available, archived_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, NULL)
  ON CONFLICT (id) DO UPDATE SET
    group_id = EXCLUDED.group_id,
    name = EXCLUDED.name,
    price_delta = EXCLUDED.price_delta,
    sort_order = EXCLUDED.sort_order,
    is_default = EXCLUDED.is_default,
    is_available = EXCLUDED.is_available,
    archived_at = NULL
`;

export const categoryModifierGroupUpsertSql = `
  INSERT INTO category_modifier_groups (category_id, group_id, sort_order)
  VALUES ($1, $2, $3)
  ON CONFLICT (category_id, group_id) DO UPDATE SET
    sort_order = EXCLUDED.sort_order
`;
