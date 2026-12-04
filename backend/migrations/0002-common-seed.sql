-- Меню development уже установлено. В staging прежний и новый каталоги имеют разные ID.
DO $catalog$
DECLARE
  category_offset integer;
  archive_table text;
  incumbent_ids uuid[];
  new_slots integer[];
  expected_new_slots integer[];
  incumbent_count integer;
BEGIN
  IF current_setting('expressa.origin') IN ('staging', 'development') THEN
    incumbent_ids := string_to_array(current_setting('expressa.incumbent_ids'), ',')::uuid[];
    new_slots := string_to_array(current_setting('expressa.new_admin_slots'), ',')::integer[];
    incumbent_count := CASE current_setting('expressa.origin') WHEN 'development' THEN 2 ELSE 1 END;
    IF cardinality(incumbent_ids) <> incumbent_count OR
       (SELECT count(*) FROM public.users WHERE account_context = 'staff' AND id = ANY(incumbent_ids)) <> incumbent_count THEN
      RAISE EXCEPTION 'Cannot identify all previously seeded staff accounts';
    END IF;
    -- При смене номера прежнего сотрудника нельзя выдать его исходный номер новому администратору.
    IF EXISTS (
      SELECT FROM public.audit_events a
      JOIN public.users u ON u.id = a.entity_id
      JOIN jsonb_array_elements(current_setting('expressa.roster')::jsonb) AS roster(person)
        ON person->>'phone' = a.after_state->>'phoneE164'
      WHERE u.id = ANY(incumbent_ids) AND a.entity_type = 'user'
        AND a.action = 'USER_CREATED' AND u.phone_e164 IS DISTINCT FROM person->>'phone'
    ) THEN
      RAISE EXCEPTION 'Historical staff identity requires an explicit migration';
    END IF;
    SELECT coalesce(array_agg(slot::integer ORDER BY slot), ARRAY[]::integer[]) INTO expected_new_slots
    FROM jsonb_array_elements(current_setting('expressa.roster')::jsonb) WITH ORDINALITY AS roster(person, slot)
    WHERE NOT EXISTS (SELECT FROM public.users WHERE account_context = 'staff' AND phone_e164 = person->>'phone');
    IF expected_new_slots <> new_slots THEN
      RAISE EXCEPTION 'Missing staff account requires a matching adoption disposition';
    END IF;
    IF current_setting('expressa.origin') = 'development' AND
       (cardinality(new_slots) <> 0 OR EXISTS (
         SELECT FROM jsonb_array_elements(current_setting('expressa.roster')::jsonb) AS roster(person)
         WHERE NOT EXISTS (SELECT FROM public.users WHERE account_context = 'staff'
           AND id = ANY(incumbent_ids) AND phone_e164 = person->>'phone')
       )) THEN
      RAISE EXCEPTION 'Initial development identities do not match the attested staff accounts';
    END IF;
  END IF;
  IF current_setting('expressa.origin') = 'staging'
     AND NOT EXISTS (SELECT FROM public.categories WHERE id IN (
       '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')) THEN
    RAISE EXCEPTION 'Cannot establish the legacy staging menu predecessor';
  END IF;
  IF current_setting('expressa.origin') = 'development' THEN
    IF NOT EXISTS (SELECT FROM public.categories WHERE id BETWEEN
        '10000000-0000-4000-8000-000000000001' AND '10000000-0000-4000-8000-000000000007') THEN
      RAISE EXCEPTION 'Cannot establish the existing customer menu predecessor';
    END IF;
    RETURN;
  END IF;
  CREATE TEMP TABLE old_categories (LIKE public.categories) ON COMMIT DROP;
  INSERT INTO old_categories (id, name, description, sort_order, is_active) VALUES
    ('00000000-0000-4000-8000-000000000001', 'Кофе', 'Кофейные напитки.', 10, true),
    ('00000000-0000-4000-8000-000000000002', 'Выпечка', 'Свежая выпечка.', 20, true);
  CREATE TEMP TABLE old_modifier_groups (LIKE public.modifier_groups) ON COMMIT DROP;
  INSERT INTO old_modifier_groups (id, name, selection_type, min_select, max_select, is_active) VALUES
    ('00000000-0000-4000-8000-000000000100', 'Молоко', 'single', 1, 1, true);
  CREATE TEMP TABLE old_products (LIKE public.products) ON COMMIT DROP;
  INSERT INTO old_products (id, category_id, name, description, portion_label, price, sort_order, is_active, is_available) VALUES
    ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001', 'Капучино', 'Эспрессо с молочной пеной.', NULL, NULL, 10, true, true),
    ('00000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-000000000001', 'Эспрессо', 'Классический двойной эспрессо.', NULL, 200, 20, true, true),
    ('00000000-0000-4000-8000-000000000030', '00000000-0000-4000-8000-000000000002', 'Круассан', 'Слоёный круассан из масляного теста.', NULL, 220, 10, true, true),
    ('00000000-0000-4000-8000-000000000040', '00000000-0000-4000-8000-000000000002', 'Чизкейк', 'Десерт временно недоступен.', NULL, 280, 20, true, false),
    ('00000000-0000-4000-8000-000000000050', '00000000-0000-4000-8000-000000000001', 'Тестовый напиток', 'Непубликуемый кандидат без размеров.', NULL, NULL, 30, false, true);
  CREATE TEMP TABLE old_product_price_choices (LIKE public.product_price_choices) ON COMMIT DROP;
  INSERT INTO old_product_price_choices (id, product_id, portion_label, price, sort_order, is_available) VALUES
    ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000010', 'S', 280, 10, true),
    ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000010', 'M', 320, 20, true),
    ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000010', 'L', 360, 30, true);
  CREATE TEMP TABLE old_modifier_options (LIKE public.modifier_options) ON COMMIT DROP;
  INSERT INTO old_modifier_options (id, group_id, name, price_delta, sort_order, is_default, is_available) VALUES
    ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000100', 'Обычное молоко', 0, 10, true, true),
    ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000100', 'Овсяное молоко', 80, 20, false, true);
  CREATE TEMP TABLE old_category_modifier_groups (LIKE public.category_modifier_groups) ON COMMIT DROP;
  INSERT INTO old_category_modifier_groups (category_id, group_id, sort_order) VALUES
    ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000100', 10);

  -- Архивируется только полностью сохранившийся граф со всеми исходными связями.
  IF current_setting('expressa.origin') = 'staging'
    AND NOT EXISTS (TABLE old_categories EXCEPT TABLE public.categories)
    AND NOT EXISTS (TABLE old_modifier_groups EXCEPT TABLE public.modifier_groups)
    AND NOT EXISTS (TABLE old_products EXCEPT TABLE public.products)
    AND NOT EXISTS (TABLE old_product_price_choices EXCEPT TABLE public.product_price_choices)
    AND NOT EXISTS (TABLE old_modifier_options EXCEPT TABLE public.modifier_options)
    AND NOT EXISTS (TABLE old_category_modifier_groups EXCEPT TABLE public.category_modifier_groups)
    AND NOT EXISTS (SELECT * FROM public.products WHERE category_id IN (SELECT id FROM old_categories)
                    EXCEPT TABLE old_products)
    AND NOT EXISTS (SELECT * FROM public.product_price_choices WHERE product_id IN (SELECT id FROM old_products)
                    EXCEPT TABLE old_product_price_choices)
    AND NOT EXISTS (SELECT * FROM public.modifier_options WHERE group_id IN (SELECT id FROM old_modifier_groups)
                    EXCEPT TABLE old_modifier_options)
    AND NOT EXISTS (SELECT * FROM public.category_modifier_groups WHERE category_id IN (SELECT id FROM old_categories) OR group_id IN (SELECT id FROM old_modifier_groups)
                    EXCEPT TABLE old_category_modifier_groups)
  THEN
    FOREACH archive_table IN ARRAY ARRAY['categories', 'modifier_groups', 'products', 'product_price_choices', 'modifier_options'] LOOP
      -- Разрешено менять только archived_at распознанных строк. Остальные поля входят в сверку.
      EXECUTE format('UPDATE pg_temp.%I SET archived_at = CURRENT_TIMESTAMP WHERE id IN (SELECT id FROM pg_temp.%I)',
                     'before_' || archive_table, 'old_' || archive_table);
      EXECUTE format('UPDATE public.%I SET archived_at = CURRENT_TIMESTAMP WHERE id IN (SELECT id FROM pg_temp.%I)',
                     archive_table, 'old_' || archive_table);
    END LOOP;
  END IF;

  SELECT COALESCE(MAX(sort_order) + 1, 0) INTO category_offset
  FROM public.categories WHERE archived_at IS NULL;

  -- Конфликт нового ID с локальной записью прерывает транзакцию.
  INSERT INTO public.categories (id, name, description, sort_order, is_active)
  SELECT seed_row.id::uuid, seed_row.name, seed_row.description, category_offset + seed_row.sort_order, seed_row.is_active
  FROM (VALUES
    ('10000000-0000-4000-8000-000000000001', 'Какао / шоколад', '', 0, true),
    ('10000000-0000-4000-8000-000000000002', 'Чай', '', 1, true),
    ('10000000-0000-4000-8000-000000000003', 'Холодные напитки', '', 2, true),
    ('10000000-0000-4000-8000-000000000004', 'Поесть', '', 3, true),
    ('10000000-0000-4000-8000-000000000005', 'Кофе классический', '', 4, true),
    ('10000000-0000-4000-8000-000000000006', 'Кофе сладкий', '', 5, true),
    ('10000000-0000-4000-8000-000000000007', 'Холодный кофе', '', 6, true)) AS seed_row(id, name, description, sort_order, is_active);
  INSERT INTO public.modifier_groups (id, name, selection_type, min_select, max_select, is_active) VALUES
    ('10000000-0000-4000-8000-000000000201', 'Сладость', 'single', 1, 1, true),
    ('10000000-0000-4000-8000-000000000202', 'Альт. молоко', 'single', 0, 1, true),
    ('10000000-0000-4000-8000-000000000203', 'Декаф', 'single', 0, 1, true),
    ('10000000-0000-4000-8000-000000000204', 'Джем', 'single', 0, 1, true),
    ('10000000-0000-4000-8000-000000000205', 'Кофейный сироп', 'single', 0, 1, true),
    ('10000000-0000-4000-8000-000000000206', 'Маршмеллоу', 'single', 0, 1, true),
    ('10000000-0000-4000-8000-000000000207', 'Налить воды', 'single', 0, 1, true),
    ('10000000-0000-4000-8000-000000000208', 'Доп. шот эспрессо', 'single', 0, 1, true),
    ('10000000-0000-4000-8000-000000000209', 'Сахар', 'single', 1, 1, true);
  INSERT INTO public.products (id, category_id, name, description, portion_label, price, sort_order, is_active, is_available) VALUES
    ('10000000-0000-4000-8000-000000000101', '10000000-0000-4000-8000-000000000001', 'Какао', '', NULL, NULL, 0, true, true),
    ('10000000-0000-4000-8000-000000000102', '10000000-0000-4000-8000-000000000001', 'Горячий шоколад', '', NULL, NULL, 1, true, true),
    ('10000000-0000-4000-8000-000000000103', '10000000-0000-4000-8000-000000000001', 'Оранжет', 'Апельсиновый какао без молока', NULL, NULL, 2, true, true),
    ('10000000-0000-4000-8000-000000000104', '10000000-0000-4000-8000-000000000001', 'Сырный шок', 'Сырный какао', NULL, NULL, 3, true, true),
    ('10000000-0000-4000-8000-000000000105', '10000000-0000-4000-8000-000000000001', 'Фундучный какао', 'Какао на пасте из фундучных ядер', NULL, NULL, 4, true, true),
    ('10000000-0000-4000-8000-000000000106', '10000000-0000-4000-8000-000000000002', 'Чай китайский', 'Крутой китайский чай!', '350 мл', 250, 5, true, true),
    ('10000000-0000-4000-8000-000000000107', '10000000-0000-4000-8000-000000000002', 'Чай летний', 'Китайский чай + цедра лимона + перечная мята', '350 мл', 300, 6, true, true),
    ('10000000-0000-4000-8000-000000000108', '10000000-0000-4000-8000-000000000003', 'Сироп а лё', 'От фр. sirop à l''eau: тоник + сироп', '450 мл', 250, 7, true, true),
    ('10000000-0000-4000-8000-000000000109', '10000000-0000-4000-8000-000000000003', 'Лимонад «Проспект МИРинда»', '', '450 мл', 280, 8, true, true),
    ('10000000-0000-4000-8000-000000000110', '10000000-0000-4000-8000-000000000003', 'Коктейль «Нежность»', 'Персиковый сок + мороженое', '450 мл', 330, 9, true, true),
    ('10000000-0000-4000-8000-000000000111', '10000000-0000-4000-8000-000000000003', 'Молочный коктейль', '', '450 мл', 330, 10, true, true),
    ('10000000-0000-4000-8000-000000000112', '10000000-0000-4000-8000-000000000004', 'Антуччи', 'Наши кофейные сухарики', '100 г', 100, 11, true, true),
    ('10000000-0000-4000-8000-000000000113', '10000000-0000-4000-8000-000000000004', 'Круассан', '', NULL, 170, 12, true, true),
    ('10000000-0000-4000-8000-000000000114', '10000000-0000-4000-8000-000000000004', 'Мороженое', 'Саровское; рекомендован кофейный сироп', NULL, NULL, 13, true, true),
    ('10000000-0000-4000-8000-000000000115', '10000000-0000-4000-8000-000000000004', 'Маффин', '', NULL, 200, 14, true, true),
    ('10000000-0000-4000-8000-000000000116', '10000000-0000-4000-8000-000000000004', 'Сырники', 'Можно добавить джем за 30 ₽', '2 шт.', 220, 15, true, true),
    ('10000000-0000-4000-8000-000000000117', '10000000-0000-4000-8000-000000000004', 'Штрудель', 'Постный: вишнёвый, яблочный или маковый', NULL, 240, 16, true, true),
    ('10000000-0000-4000-8000-000000000118', '10000000-0000-4000-8000-000000000004', 'Горячий бутерброд', 'Да, тот самый!', NULL, 300, 17, true, true),
    ('10000000-0000-4000-8000-000000000119', '10000000-0000-4000-8000-000000000005', 'Эспрессо', 'Двойной эспрессо', '65 мл', 180, 18, true, true),
    ('10000000-0000-4000-8000-000000000120', '10000000-0000-4000-8000-000000000005', 'Американо', '', NULL, NULL, 19, true, true),
    ('10000000-0000-4000-8000-000000000121', '10000000-0000-4000-8000-000000000005', 'Флэт уайт', 'Как капучино, только покрепче', '180 мл', 240, 20, true, true),
    ('10000000-0000-4000-8000-000000000122', '10000000-0000-4000-8000-000000000005', 'Капучино', '', NULL, NULL, 21, true, true),
    ('10000000-0000-4000-8000-000000000123', '10000000-0000-4000-8000-000000000005', 'Латте', 'Как капучино, только помягче', '350 мл', 270, 22, true, true),
    ('10000000-0000-4000-8000-000000000124', '10000000-0000-4000-8000-000000000006', 'Раф', '', NULL, NULL, 23, true, true),
    ('10000000-0000-4000-8000-000000000125', '10000000-0000-4000-8000-000000000006', 'Сырный раф', '', '350 мл', 330, 24, true, true),
    ('10000000-0000-4000-8000-000000000126', '10000000-0000-4000-8000-000000000006', 'Раффундук', 'Раф с фундучной пастой', '350 мл', 330, 25, true, true),
    ('10000000-0000-4000-8000-000000000127', '10000000-0000-4000-8000-000000000006', 'Моккачино', 'Шоколадный капучино', NULL, NULL, 26, true, true),
    ('10000000-0000-4000-8000-000000000128', '10000000-0000-4000-8000-000000000007', 'Айс-латте', 'Холодный латте', '350 мл', 290, 27, true, true),
    ('10000000-0000-4000-8000-000000000129', '10000000-0000-4000-8000-000000000007', 'Гляссе', 'Американо + мороженое', '350 мл', 290, 28, true, true),
    ('10000000-0000-4000-8000-000000000130', '10000000-0000-4000-8000-000000000007', 'Бамбл', 'Эспрессо + апельсиновый сок + сироп', '350 мл', 330, 29, true, true),
    ('10000000-0000-4000-8000-000000000131', '10000000-0000-4000-8000-000000000007', 'Эспрессо-тоник', 'Эспрессо + тоник + сироп', '350 мл', 330, 30, true, true),
    ('10000000-0000-4000-8000-000000000132', '10000000-0000-4000-8000-000000000007', 'Кофе-шейк', 'Молочный коктейль + эспрессо', '450 мл', 350, 31, true, true),
    ('10000000-0000-4000-8000-000000000133', '10000000-0000-4000-8000-000000000007', 'Аффогато', 'Десерт: мороженое + эспрессо', '110 г', 300, 32, true, true);
  INSERT INTO public.product_price_choices (id, product_id, portion_label, price, sort_order, is_available) VALUES
    ('10000000-0000-4000-8200-000001010001', '10000000-0000-4000-8000-000000000101', 'S', 240, 0, true),
    ('10000000-0000-4000-8200-000001010002', '10000000-0000-4000-8000-000000000101', 'M', 280, 1, true),
    ('10000000-0000-4000-8200-000001020001', '10000000-0000-4000-8000-000000000102', 'S', 260, 0, true),
    ('10000000-0000-4000-8200-000001020002', '10000000-0000-4000-8000-000000000102', 'M', 300, 1, true),
    ('10000000-0000-4000-8200-000001030001', '10000000-0000-4000-8000-000000000103', 'S', 280, 0, true),
    ('10000000-0000-4000-8200-000001030002', '10000000-0000-4000-8000-000000000103', 'M', 320, 1, true),
    ('10000000-0000-4000-8200-000001040001', '10000000-0000-4000-8000-000000000104', 'S', 280, 0, true),
    ('10000000-0000-4000-8200-000001040002', '10000000-0000-4000-8000-000000000104', 'M', 320, 1, true),
    ('10000000-0000-4000-8200-000001050001', '10000000-0000-4000-8000-000000000105', 'S', 280, 0, true),
    ('10000000-0000-4000-8200-000001050002', '10000000-0000-4000-8000-000000000105', 'M', 320, 1, true),
    ('10000000-0000-4000-8200-000001140001', '10000000-0000-4000-8000-000000000114', 'S', 110, 0, true),
    ('10000000-0000-4000-8200-000001140002', '10000000-0000-4000-8000-000000000114', 'M', 190, 1, true),
    ('10000000-0000-4000-8200-000001200001', '10000000-0000-4000-8000-000000000120', 'S', 220, 0, true),
    ('10000000-0000-4000-8200-000001200002', '10000000-0000-4000-8000-000000000120', 'M', 260, 1, true),
    ('10000000-0000-4000-8200-000001220001', '10000000-0000-4000-8000-000000000122', 'S', 250, 0, true),
    ('10000000-0000-4000-8200-000001220002', '10000000-0000-4000-8000-000000000122', 'M', 290, 1, true),
    ('10000000-0000-4000-8200-000001240001', '10000000-0000-4000-8000-000000000124', 'S', 270, 0, true),
    ('10000000-0000-4000-8200-000001240002', '10000000-0000-4000-8000-000000000124', 'M', 310, 1, true),
    ('10000000-0000-4000-8200-000001270001', '10000000-0000-4000-8000-000000000127', 'S', 290, 0, true),
    ('10000000-0000-4000-8200-000001270002', '10000000-0000-4000-8000-000000000127', 'M', 340, 1, true);
  INSERT INTO public.modifier_options (id, group_id, name, price_delta, sort_order, is_default, is_available) VALUES
    ('10000000-0000-4000-8000-000000000301', '10000000-0000-4000-8000-000000000201', 'Сладкий', 0, 0, true, true),
    ('10000000-0000-4000-8000-000000000302', '10000000-0000-4000-8000-000000000201', 'Несладкий', 0, 1, false, true),
    ('10000000-0000-4000-8000-000000000303', '10000000-0000-4000-8000-000000000202', 'Альт. молоко', 40, 2, true, true),
    ('10000000-0000-4000-8000-000000000304', '10000000-0000-4000-8000-000000000203', 'Декаф', 40, 3, true, true),
    ('10000000-0000-4000-8000-000000000305', '10000000-0000-4000-8000-000000000204', 'Джем', 30, 4, true, true),
    ('10000000-0000-4000-8000-000000000306', '10000000-0000-4000-8000-000000000205', 'Кофейный сироп', 40, 5, true, true),
    ('10000000-0000-4000-8000-000000000307', '10000000-0000-4000-8000-000000000206', 'Маршмеллоу', 30, 6, true, true),
    ('10000000-0000-4000-8000-000000000313', '10000000-0000-4000-8000-000000000207', 'Без добавления воды', 0, 7, true, true),
    ('10000000-0000-4000-8000-000000000308', '10000000-0000-4000-8000-000000000207', 'Налить воды', 40, 8, false, true),
    ('10000000-0000-4000-8000-000000000309', '10000000-0000-4000-8000-000000000208', 'Доп. шот эспрессо', 70, 9, true, true),
    ('10000000-0000-4000-8000-000000000310', '10000000-0000-4000-8000-000000000209', 'С сахаром', 0, 10, true, true),
    ('10000000-0000-4000-8000-000000000311', '10000000-0000-4000-8000-000000000209', 'Без сахара', 0, 11, false, true);
  INSERT INTO public.category_modifier_groups (category_id, group_id, sort_order) VALUES
    ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000209', 0),
    ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000207', 1),
    ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000209', 0),
    ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000203', 1),
    ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000208', 2),
    ('10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000209', 0),
    ('10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000203', 1),
    ('10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000208', 2),
    ('10000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000209', 0),
    ('10000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000203', 1),
    ('10000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000208', 2);
END;
$catalog$;

INSERT INTO public.service_operating_settings (id, weekly_hours, slot_capacity)
SELECT 1, jsonb_agg(jsonb_build_object('opensAt', '09:00', 'closesAt', '20:00')), 5
FROM generate_series(1, 7)
HAVING current_setting('expressa.origin') = 'provision'
ON CONFLICT (id) DO NOTHING;

-- Существующая рабочая учётная запись сохраняет свои права и блокировки.
WITH created AS (
  INSERT INTO public.users (name, phone_e164, account_context)
  SELECT admin.name, admin.phone, 'staff'
  FROM jsonb_to_recordset(current_setting('expressa.roster')::jsonb) AS admin(name text, phone text)
  ON CONFLICT (phone_e164, account_context) DO NOTHING
  RETURNING *
), memberships AS (
  INSERT INTO public.employees (user_id, role)
  SELECT id, 'administrator' FROM created RETURNING user_id
)
INSERT INTO public.audit_events (actor_id, entity_type, entity_id, action, before_state, after_state, request_id)
SELECT u.id, 'user', u.id, 'USER_CREATED', 'null'::jsonb,
       jsonb_build_object('id', u.id, 'accountContext', 'staff', 'name', u.name, 'phoneE164', u.phone_e164,
                          'customer', NULL, 'employee', jsonb_build_object('role', 'administrator', 'accessEnabled', true),
                          'blocked', false, 'createdAt', u.created_at, 'updatedAt', u.updated_at),
       'operations:' || gen_random_uuid()
FROM created u JOIN memberships ON memberships.user_id = u.id;
