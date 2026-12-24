export { catalogSeed } from "./seed-catalog";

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
  INSERT INTO modifier_groups (id, name, selection_type, min_select, max_select, is_active, display_mode, sections, archived_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NULL)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    display_mode = EXCLUDED.display_mode,
    sections = EXCLUDED.sections,
    selection_type = EXCLUDED.selection_type,
    min_select = EXCLUDED.min_select,
    max_select = EXCLUDED.max_select,
    is_active = EXCLUDED.is_active,
    archived_at = NULL
`;

export const modifierOptionUpsertSql = `
  INSERT INTO modifier_options (
    id, group_id, name, price_delta, sort_order, is_default, is_available, section_id, inherits_price, archived_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8::uuid, $8::uuid IS NOT NULL, NULL)
  ON CONFLICT (id) DO UPDATE SET
    group_id = EXCLUDED.group_id,
    name = EXCLUDED.name,
    price_delta = EXCLUDED.price_delta,
    sort_order = EXCLUDED.sort_order,
    is_default = EXCLUDED.is_default,
    section_id = EXCLUDED.section_id,
    inherits_price = EXCLUDED.inherits_price,
    is_available = EXCLUDED.is_available,
    archived_at = NULL
`;

export const categoryModifierGroupUpsertSql = `
  INSERT INTO category_modifier_groups (category_id, group_id, sort_order)
  VALUES ($1, $2, $3)
  ON CONFLICT (category_id, group_id) DO UPDATE SET
    sort_order = EXCLUDED.sort_order
`;
