ALTER TABLE orders ADD COLUMN customer_comment text
  CHECK (customer_comment IS NULL OR (btrim(customer_comment) <> '' AND char_length(customer_comment) <= 300));
ALTER TABLE modifier_groups ADD COLUMN display_mode text NOT NULL DEFAULT 'buttons'
  CHECK (display_mode IN ('buttons','picker'));

DO $menu$
DECLARE
  syrup constant uuid := '30000000-0000-4000-8000-000000000203';
  original constant uuid := '30000000-0000-4000-8000-000000000303';
  temperature constant uuid := '30000000-0000-4000-8000-000000000208';
  syrup_flavours constant text[] := ARRAY[
      'Лаванда', 'Карамель', 'Солёная карамель', 'Ваниль', 'Шоколадный трюфель', 'Пряная груша', 'Малина', 'Специи', 'Имбирный пряник', 'Кленовый', 'Каштан', 'Вишня', 'Лесной орех', 'Миндаль', 'Мята', 'Ириска', 'Гренадин', 'Чёрная смородина', 'Тыква'
    ];
BEGIN
  -- Сохраняем доработанные вручную группы. Старый ID не присваиваем новому вкусу.
  IF EXISTS (SELECT FROM modifier_groups WHERE id = syrup AND name = 'Сироп'
      AND selection_type = 'single' AND min_select = 0 AND archived_at IS NULL)
     AND EXISTS (SELECT FROM modifier_options WHERE id = original AND group_id = syrup
      AND name = 'Сироп' AND price_delta = 30 AND archived_at IS NULL)
     AND NOT EXISTS (SELECT FROM modifier_options WHERE group_id = syrup
      AND id <> original AND archived_at IS NULL)
  THEN
    -- Старые заказы продолжают ссылаться на прежнюю добавку.
    UPDATE modifier_options SET archived_at = CURRENT_TIMESTAMP WHERE id = original;
    UPDATE pg_temp.before_modifier_options SET archived_at = CURRENT_TIMESTAMP WHERE id = original;

    INSERT INTO modifier_options (id, group_id, name, price_delta, sort_order, is_default, is_available)
    SELECT ('30000000-0000-4000-8000-' || lpad((319 + i)::text, 12, '0'))::uuid,
      syrup, flavour, 30, i-1, i = 1, old.is_available
    FROM unnest(syrup_flavours) WITH ORDINALITY AS flavours(flavour, i)
    CROSS JOIN modifier_options old WHERE old.id = original;

    UPDATE modifier_groups
    SET name = 'Сиропы', display_mode = 'picker', selection_type = 'multiple',
        max_select = cardinality(syrup_flavours)
    WHERE id = syrup;
    UPDATE pg_temp.before_modifier_groups
    SET name = 'Сиропы', selection_type = 'multiple', max_select = cardinality(syrup_flavours)
    WHERE id = syrup;
  END IF;

  INSERT INTO modifier_groups (id, name, selection_type, min_select, max_select)
  VALUES (temperature, 'Температура', 'single', 0, 1);

  INSERT INTO modifier_options (id, group_id, name, price_delta, sort_order, is_default)
  VALUES
    ('30000000-0000-4000-8000-000000000309', temperature, 'Обычная', 0, 0, true),
    ('30000000-0000-4000-8000-000000000310', temperature, 'Похолоднее', 0, 1, false),
    ('30000000-0000-4000-8000-000000000311', temperature, 'Погорячее', 0, 2, false);

  INSERT INTO category_modifier_groups (category_id, group_id, sort_order)
  SELECT c.id, temperature, coalesce(max(link.sort_order), -1) + 1
  FROM categories c LEFT JOIN category_modifier_groups link ON link.category_id = c.id
  WHERE c.archived_at IS NULL AND c.id IN (
    '30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000005','30000000-0000-4000-8000-000000000006'
  )
  GROUP BY c.id;
END;
$menu$;
