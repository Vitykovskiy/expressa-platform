DO $catalog$
DECLARE
  target text := current_setting('expressa.target', true);
  archive_table text;
  category_offset integer;
BEGIN
  IF target = 'development' THEN
    RETURN;
  ELSIF target = 'production' THEN
    -- Ordinary provisioning retains its existing common seed.
    IF current_setting('expressa.origin', true) = 'provision' AND EXISTS (
      SELECT FROM public.schema_migrations WHERE version = 2 AND name = '0002-common-seed.sql'
    ) THEN
      RETURN;
    END IF;

    IF NOT EXISTS (
      SELECT FROM public.schema_migrations WHERE version = 2 AND name = '0002-close-order-intake.sql'
    ) OR (SELECT value FROM public.service_settings WHERE key = 'accepts_new_orders') IS DISTINCT FROM false
      OR EXISTS (SELECT FROM public.categories)
      OR EXISTS (SELECT FROM public.products)
      OR EXISTS (SELECT FROM public.product_price_choices)
      OR EXISTS (SELECT FROM public.modifier_groups)
      OR EXISTS (SELECT FROM public.modifier_options)
      OR EXISTS (SELECT FROM public.category_modifier_groups)
    THEN
      RAISE EXCEPTION 'Production catalog initialization requires the schema-only predecessor, an empty catalog and closed order intake';
    END IF;
  ELSIF target = 'staging' THEN
    CREATE TEMP TABLE retire_products ON COMMIT DROP AS
      SELECT p.id, p.category_id
      FROM public.products p
      JOIN public.categories c ON c.id = p.category_id
      CROSS JOIN LATERAL (
        SELECT EXISTS (
          SELECT FROM public.product_price_choices choice
          WHERE choice.product_id = p.id AND choice.archived_at IS NULL
        ) AS has_price_choices
      ) pricing
      WHERE c.is_active AND c.archived_at IS NULL
        AND p.is_active AND p.archived_at IS NULL
        AND (CASE WHEN pricing.has_price_choices THEN p.price IS NULL AND p.portion_label IS NULL
                  ELSE p.price IS NOT NULL END);

    CREATE TEMP TABLE retire_categories ON COMMIT DROP AS
      SELECT DISTINCT retiring.category_id AS id
      FROM pg_temp.retire_products retiring
      WHERE NOT EXISTS (
        SELECT FROM public.products p
        WHERE p.category_id = retiring.category_id AND p.archived_at IS NULL
          AND p.id NOT IN (SELECT id FROM pg_temp.retire_products)
      );
    CREATE TEMP TABLE retire_product_price_choices ON COMMIT DROP AS
      SELECT id FROM public.product_price_choices
      WHERE archived_at IS NULL AND product_id IN (SELECT id FROM pg_temp.retire_products);

    CREATE TEMP TABLE retire_modifier_groups ON COMMIT DROP AS
      SELECT id FROM public.modifier_groups g
      WHERE archived_at IS NULL
        AND (
          g.id = '00000000-0000-4000-8000-000000000100'
          OR g.id BETWEEN '10000000-0000-4000-8000-000000000201' AND '10000000-0000-4000-8000-000000000209'
        )
        AND NOT EXISTS (
          SELECT FROM public.category_modifier_groups link
          JOIN public.categories c ON c.id = link.category_id
          WHERE link.group_id = g.id AND c.archived_at IS NULL
            AND c.id NOT IN (SELECT id FROM pg_temp.retire_categories)
        );
    CREATE TEMP TABLE retire_modifier_options ON COMMIT DROP AS
      SELECT id FROM public.modifier_options
      WHERE archived_at IS NULL AND group_id IN (SELECT id FROM pg_temp.retire_modifier_groups);

    FOREACH archive_table IN ARRAY ARRAY['categories', 'products', 'product_price_choices', 'modifier_groups', 'modifier_options'] LOOP
      -- Record the allowed archive change in the preservation snapshot too.
      EXECUTE format('UPDATE pg_temp.%I SET archived_at = CURRENT_TIMESTAMP WHERE id IN (SELECT id FROM pg_temp.%I)',
                     'before_' || archive_table, 'retire_' || archive_table);
      EXECUTE format('UPDATE public.%I SET archived_at = CURRENT_TIMESTAMP WHERE id IN (SELECT id FROM pg_temp.%I)',
                     archive_table, 'retire_' || archive_table);
    END LOOP;
  ELSE
    RAISE EXCEPTION 'Unknown database target for catalog initialization';
  END IF;

  -- This revision snapshots the same photo menu as the disposable database seed.
  SELECT coalesce(max(sort_order) + 1, 0) INTO category_offset
  FROM public.categories WHERE is_active AND archived_at IS NULL;
  INSERT INTO public.categories (id, name, description, sort_order, is_active)
  SELECT seed.id::uuid, seed.name, seed.description, category_offset + seed.sort_order, seed.is_active
  FROM (VALUES
    ('30000000-0000-4000-8000-000000000001', 'Какао / шоколад', '', 0, true),
    ('30000000-0000-4000-8000-000000000002', 'Чай', '', 1, true),
    ('30000000-0000-4000-8000-000000000003', 'Не кофе', '', 2, true),
    ('30000000-0000-4000-8000-000000000004', 'Поесть', '', 3, true),
    ('30000000-0000-4000-8000-000000000005', 'Кофе классический', '', 4, true),
    ('30000000-0000-4000-8000-000000000006', 'Кофе сладкий', '', 5, true)
  ) AS seed(id, name, description, sort_order, is_active);

  INSERT INTO public.products (id, category_id, name, description, portion_label, price, sort_order, is_active, is_available) VALUES
    ('30000000-0000-4000-8000-000000000101', '30000000-0000-4000-8000-000000000001', 'Какао', 'Сладкое или несладкое', NULL, NULL, 0, true, true),
    ('30000000-0000-4000-8000-000000000102', '30000000-0000-4000-8000-000000000001', 'Горячий шоколад', '', NULL, NULL, 1, true, true),
    ('30000000-0000-4000-8000-000000000103', '30000000-0000-4000-8000-000000000001', 'Оранжета', 'Апельсиновый какао без молока', NULL, NULL, 2, true, true),
    ('30000000-0000-4000-8000-000000000104', '30000000-0000-4000-8000-000000000001', 'Сырный шок', 'Сырный какао', NULL, NULL, 3, true, true),
    ('30000000-0000-4000-8000-000000000105', '30000000-0000-4000-8000-000000000001', 'Фундучный какао', 'Какао на пасте фундучных ядер', NULL, NULL, 4, true, true),
    ('30000000-0000-4000-8000-000000000106', '30000000-0000-4000-8000-000000000002', 'Чай китайский', 'Крутой китайский чай!', '350 мл', 250, 0, true, true),
    ('30000000-0000-4000-8000-000000000107', '30000000-0000-4000-8000-000000000002', 'Тон Лимон', 'Китайский чай, цедра лимона и травы', '350 мл', 300, 1, true, true),
    ('30000000-0000-4000-8000-000000000108', '30000000-0000-4000-8000-000000000002', 'Матча-флэт', '', '180 мл', 260, 2, true, true),
    ('30000000-0000-4000-8000-000000000109', '30000000-0000-4000-8000-000000000002', 'Матча-латте', '', '350 мл', 300, 3, true, true),
    ('30000000-0000-4000-8000-000000000110', '30000000-0000-4000-8000-000000000003', 'Пу-пу-пунш', 'Апельсиновый или вишневый горячий напиток со специями', '450 мл', 300, 0, true, true),
    ('30000000-0000-4000-8000-000000000111', '30000000-0000-4000-8000-000000000003', 'Снежность', 'Горячий молочный коктейль со вкусом лаванды', '450 мл', 300, 1, true, true),
    ('30000000-0000-4000-8000-000000000112', '30000000-0000-4000-8000-000000000004', 'Крем-суп на сливках', 'Рыбный!', NULL, 240, 0, true, true),
    ('30000000-0000-4000-8000-000000000113', '30000000-0000-4000-8000-000000000004', 'Крок-месье', 'Горячий сэндвич', NULL, 300, 1, true, true),
    ('30000000-0000-4000-8000-000000000114', '30000000-0000-4000-8000-000000000004', 'Антуччи', 'Наши кофейные сухарики', NULL, 100, 2, true, true),
    ('30000000-0000-4000-8000-000000000115', '30000000-0000-4000-8000-000000000004', 'Круассан', '', NULL, 170, 3, true, true),
    ('30000000-0000-4000-8000-000000000116', '30000000-0000-4000-8000-000000000004', 'Маффин', '', NULL, 200, 4, true, true),
    ('30000000-0000-4000-8000-000000000117', '30000000-0000-4000-8000-000000000004', 'Блинчики', '', '2 шт.', 180, 5, true, true),
    ('30000000-0000-4000-8000-000000000118', '30000000-0000-4000-8000-000000000004', 'Сырники', '', '2 шт.', 220, 6, true, true),
    ('30000000-0000-4000-8000-000000000119', '30000000-0000-4000-8000-000000000004', 'Штрудель', 'Постный, маковый', NULL, 240, 7, true, true),
    ('30000000-0000-4000-8000-000000000120', '30000000-0000-4000-8000-000000000005', 'Экспресса', 'Двойной эспрессо', '40 мл', 180, 0, true, true),
    ('30000000-0000-4000-8000-000000000121', '30000000-0000-4000-8000-000000000005', 'Американо', '', NULL, NULL, 1, true, true),
    ('30000000-0000-4000-8000-000000000122', '30000000-0000-4000-8000-000000000005', 'Фильтр-кофе', '', NULL, NULL, 2, true, true),
    ('30000000-0000-4000-8000-000000000123', '30000000-0000-4000-8000-000000000005', 'Флэт уайт', 'Как капучино, только покрепче', '180 мл', 240, 3, true, true),
    ('30000000-0000-4000-8000-000000000124', '30000000-0000-4000-8000-000000000005', 'Капучино', '', NULL, NULL, 4, true, true),
    ('30000000-0000-4000-8000-000000000125', '30000000-0000-4000-8000-000000000005', 'Латте', 'Как капучино, только помягче', '350 мл', 270, 5, true, true),
    ('30000000-0000-4000-8000-000000000126', '30000000-0000-4000-8000-000000000006', 'Вишневый фильтр', '', NULL, NULL, 0, true, true),
    ('30000000-0000-4000-8000-000000000127', '30000000-0000-4000-8000-000000000006', 'Раф', '', NULL, NULL, 1, true, true),
    ('30000000-0000-4000-8000-000000000128', '30000000-0000-4000-8000-000000000006', 'Сырный раф', '', '350 мл', 330, 2, true, true),
    ('30000000-0000-4000-8000-000000000129', '30000000-0000-4000-8000-000000000006', 'Раффундук', 'Раф с фундучной пастой', '350 мл', 330, 3, true, true),
    ('30000000-0000-4000-8000-000000000130', '30000000-0000-4000-8000-000000000006', 'Мокко', 'Шоколадный капучино', NULL, NULL, 4, true, true),
    ('30000000-0000-4000-8000-000000000131', '30000000-0000-4000-8000-000000000006', 'Бамбл-горяч', 'Апельсин или вишня', '350 мл', 330, 5, true, true),
    ('30000000-0000-4000-8000-000000000132', '30000000-0000-4000-8000-000000000006', 'Альма-мадре', 'Сливочный сладкий черный кофе с кориандром', '165 мл', 280, 6, true, true);

  INSERT INTO public.product_price_choices (id, product_id, portion_label, price, sort_order, is_available) VALUES
    ('30000000-0000-4000-8000-000000001011', '30000000-0000-4000-8000-000000000101', '250 мл', 240, 0, true),
    ('30000000-0000-4000-8000-000000001012', '30000000-0000-4000-8000-000000000101', '350 мл', 280, 1, true),
    ('30000000-0000-4000-8000-000000001021', '30000000-0000-4000-8000-000000000102', '250 мл', 260, 0, true),
    ('30000000-0000-4000-8000-000000001022', '30000000-0000-4000-8000-000000000102', '350 мл', 300, 1, true),
    ('30000000-0000-4000-8000-000000001031', '30000000-0000-4000-8000-000000000103', '250 мл', 280, 0, true),
    ('30000000-0000-4000-8000-000000001032', '30000000-0000-4000-8000-000000000103', '350 мл', 320, 1, true),
    ('30000000-0000-4000-8000-000000001041', '30000000-0000-4000-8000-000000000104', '250 мл', 280, 0, true),
    ('30000000-0000-4000-8000-000000001042', '30000000-0000-4000-8000-000000000104', '350 мл', 320, 1, true),
    ('30000000-0000-4000-8000-000000001051', '30000000-0000-4000-8000-000000000105', '250 мл', 280, 0, true),
    ('30000000-0000-4000-8000-000000001052', '30000000-0000-4000-8000-000000000105', '350 мл', 320, 1, true),
    ('30000000-0000-4000-8000-000000001211', '30000000-0000-4000-8000-000000000121', '180 мл', 220, 0, true),
    ('30000000-0000-4000-8000-000000001212', '30000000-0000-4000-8000-000000000121', '300 мл', 260, 1, true),
    ('30000000-0000-4000-8000-000000001221', '30000000-0000-4000-8000-000000000122', '250 мл', 220, 0, true),
    ('30000000-0000-4000-8000-000000001222', '30000000-0000-4000-8000-000000000122', '350 мл', 260, 1, true),
    ('30000000-0000-4000-8000-000000001241', '30000000-0000-4000-8000-000000000124', '250 мл', 250, 0, true),
    ('30000000-0000-4000-8000-000000001242', '30000000-0000-4000-8000-000000000124', '350 мл', 290, 1, true),
    ('30000000-0000-4000-8000-000000001261', '30000000-0000-4000-8000-000000000126', '250 мл', 290, 0, true),
    ('30000000-0000-4000-8000-000000001262', '30000000-0000-4000-8000-000000000126', '350 мл', 330, 1, true),
    ('30000000-0000-4000-8000-000000001271', '30000000-0000-4000-8000-000000000127', '250 мл', 270, 0, true),
    ('30000000-0000-4000-8000-000000001272', '30000000-0000-4000-8000-000000000127', '350 мл', 310, 1, true),
    ('30000000-0000-4000-8000-000000001301', '30000000-0000-4000-8000-000000000130', '250 мл', 300, 0, true),
    ('30000000-0000-4000-8000-000000001302', '30000000-0000-4000-8000-000000000130', '350 мл', 360, 1, true);

  INSERT INTO public.modifier_groups (id, name, selection_type, min_select, max_select, is_active) VALUES
    ('30000000-0000-4000-8000-000000000201', 'Альт. молоко', 'single', 0, 1, true),
    ('30000000-0000-4000-8000-000000000202', 'Декаф', 'single', 0, 1, true),
    ('30000000-0000-4000-8000-000000000203', 'Сироп', 'single', 0, 1, true),
    ('30000000-0000-4000-8000-000000000204', 'Маршмеллоу', 'single', 0, 1, true),
    ('30000000-0000-4000-8000-000000000205', 'Налить воды', 'single', 0, 1, true),
    ('30000000-0000-4000-8000-000000000206', 'Доп. шот эспрессо', 'single', 0, 1, true);

  INSERT INTO public.modifier_options (id, group_id, name, price_delta, sort_order, is_default, is_available) VALUES
    ('30000000-0000-4000-8000-000000000301', '30000000-0000-4000-8000-000000000201', 'Альт. молоко', 40, 0, true, true),
    ('30000000-0000-4000-8000-000000000302', '30000000-0000-4000-8000-000000000202', 'Декаф (кофе без кофеина)', 40, 0, true, true),
    ('30000000-0000-4000-8000-000000000303', '30000000-0000-4000-8000-000000000203', 'Сироп', 30, 0, true, true),
    ('30000000-0000-4000-8000-000000000304', '30000000-0000-4000-8000-000000000204', 'Маршмеллоу', 30, 0, true, true),
    ('30000000-0000-4000-8000-000000000305', '30000000-0000-4000-8000-000000000205', 'Налить воды (горячей или холодной)', 40, 0, true, true),
    ('30000000-0000-4000-8000-000000000306', '30000000-0000-4000-8000-000000000206', 'Доп. шот эспрессо', 70, 0, true, true);
END;
$catalog$;
