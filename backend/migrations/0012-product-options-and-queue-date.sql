CREATE TABLE product_modifier_groups (
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  group_id uuid NOT NULL REFERENCES modifier_groups (id) ON DELETE RESTRICT,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  PRIMARY KEY (product_id, group_id),
  UNIQUE (product_id, sort_order)
);

-- Общие настройки категории и дополнительные группы конкретного товара.
CREATE VIEW menu_modifier_groups AS
  SELECT category_id, NULL::uuid AS product_id, group_id, sort_order
  FROM category_modifier_groups
  UNION ALL
  SELECT p.category_id, link.product_id, link.group_id, link.sort_order
  FROM product_modifier_groups link
  JOIN products p ON p.id = link.product_id
  WHERE NOT EXISTS (
    SELECT FROM category_modifier_groups c
    WHERE c.category_id = p.category_id AND c.group_id = link.group_id
  );

CREATE INDEX orders_created_at_id_idx ON orders (created_at DESC, id ASC);

DO $$
DECLARE
  milk constant uuid := '30000000-0000-4000-8000-000000000201';
  original constant uuid := '30000000-0000-4000-8000-000000000301';
  cocoa constant uuid := '30000000-0000-4000-8000-000000000101';
  sweetness constant uuid := '30000000-0000-4000-8000-000000000209';
BEGIN
  -- Не приписываем старым заказам конкретный вид молока и не меняем настроенные группы.
  IF EXISTS (SELECT FROM modifier_groups WHERE id = milk AND name = 'Альт. молоко'
      AND selection_type = 'single' AND display_mode = 'buttons' AND min_select = 0
      AND max_select = 1 AND archived_at IS NULL AND is_active)
    AND EXISTS (SELECT FROM modifier_options WHERE id = original AND group_id = milk
      AND name = 'Альт. молоко' AND price_delta = 40 AND is_available AND archived_at IS NULL)
    AND NOT EXISTS (SELECT FROM modifier_options WHERE group_id = milk AND id <> original) THEN
    UPDATE modifier_options SET archived_at = CURRENT_TIMESTAMP WHERE id = original;
    UPDATE pg_temp.before_modifier_options SET archived_at = CURRENT_TIMESTAMP WHERE id = original;
    UPDATE modifier_groups SET name = 'Альтернативное молоко', display_mode = 'picker', min_select = 1 WHERE id = milk;
    UPDATE pg_temp.before_modifier_groups SET name = 'Альтернативное молоко', display_mode = 'picker', min_select = 1 WHERE id = milk;

    INSERT INTO modifier_options (id, group_id, name, price_delta, sort_order, is_default) VALUES
      ('30000000-0000-4000-8000-000000000340', milk, 'Обычное молоко', 0, 0, true),
      ('30000000-0000-4000-8000-000000000341', milk, 'Кокосовое молоко', 40, 1, false),
      ('30000000-0000-4000-8000-000000000342', milk, 'Миндальное молоко', 40, 2, false),
      ('30000000-0000-4000-8000-000000000343', milk, 'Фундучное молоко', 40, 3, false),
      ('30000000-0000-4000-8000-000000000344', milk, 'Безлактозное молоко', 40, 4, false);
  END IF;

  IF EXISTS (SELECT FROM products WHERE id = cocoa AND name = 'Какао' AND archived_at IS NULL)
    AND NOT EXISTS (SELECT FROM modifier_groups WHERE id = sweetness OR (name = 'Сладость' AND archived_at IS NULL)) THEN
    INSERT INTO modifier_groups (id, name, selection_type, min_select, max_select)
    VALUES (sweetness, 'Сладость', 'single', 1, 1);
    INSERT INTO modifier_options (id, group_id, name, price_delta, sort_order, is_default) VALUES
      ('30000000-0000-4000-8000-000000000345', sweetness, 'Сладкое', 0, 0, true),
      ('30000000-0000-4000-8000-000000000346', sweetness, 'Несладкое', 0, 1, false);
    INSERT INTO product_modifier_groups (product_id, group_id, sort_order) VALUES (cocoa, sweetness, 0);
  END IF;
END;
$$;
