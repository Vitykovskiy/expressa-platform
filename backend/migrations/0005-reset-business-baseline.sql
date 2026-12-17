DO $reset$
DECLARE
  target text := current_setting('expressa.target', true);
BEGIN
  IF target IS NULL OR target NOT IN ('development', 'staging', 'production') THEN
    RAISE EXCEPTION 'Unknown database target for the business baseline reset';
  END IF;

  CREATE TEMP TABLE baseline_administrators ON COMMIT DROP AS
    SELECT roster.name, roster.phone, u.id AS existing_user_id
    FROM jsonb_to_recordset(current_setting('expressa.roster')::jsonb)
      AS roster(name text, phone text)
    LEFT JOIN public.users u ON u.account_context = 'staff' AND u.phone_e164 = roster.phone;

  IF (SELECT count(*) FROM pg_temp.baseline_administrators) <> 2
     OR (SELECT count(DISTINCT phone) FROM pg_temp.baseline_administrators) <> 2
     OR EXISTS (
       SELECT FROM pg_temp.baseline_administrators
       WHERE name IS NULL OR btrim(name) = '' OR phone !~ '^\+7[0-9]{10}$'
     )
  THEN
    RAISE EXCEPTION 'The business baseline reset requires two distinct configured administrators';
  END IF;

  -- The approved reset replaces these tables entirely. All other rows stay under preservation checks.
  TRUNCATE TABLE
    pg_temp.before_order_item_modifiers, pg_temp.before_order_items,
    pg_temp.before_order_events, pg_temp.before_orders, pg_temp.before_order_daily_counters,
    pg_temp.before_audit_events, pg_temp.before_sessions, pg_temp.before_push_subscriptions,
    pg_temp.before_otp_challenges, pg_temp.before_auth_otp_security_throttles, pg_temp.before_customers,
    pg_temp.before_category_modifier_groups, pg_temp.before_product_price_choices, pg_temp.before_products,
    pg_temp.before_modifier_options, pg_temp.before_modifier_groups, pg_temp.before_categories;

  DELETE FROM pg_temp.before_employees e
  WHERE NOT EXISTS (
    SELECT FROM pg_temp.baseline_administrators a WHERE a.existing_user_id = e.user_id
  );
  DELETE FROM pg_temp.before_users u
  WHERE NOT EXISTS (
    SELECT FROM pg_temp.baseline_administrators a WHERE a.existing_user_id = u.id
  );

  UPDATE pg_temp.before_users u
  SET name = a.name, blocked_at = NULL, blocked_by = NULL, updated_at = CURRENT_TIMESTAMP
  FROM pg_temp.baseline_administrators a
  WHERE a.existing_user_id = u.id AND (u.name IS DISTINCT FROM a.name OR u.blocked_at IS NOT NULL);
  UPDATE pg_temp.before_employees
  SET role = 'administrator', access_disabled_at = NULL, access_disabled_by = NULL,
      updated_at = CURRENT_TIMESTAMP
  WHERE role <> 'administrator' OR access_disabled_at IS NOT NULL;

  -- Settings keep their values, but the attribution to past operators is reset.
  UPDATE pg_temp.before_service_settings SET updated_by = NULL, updated_at = NULL;
  UPDATE pg_temp.before_service_operating_settings SET updated_by = NULL, updated_at = NULL;
  UPDATE public.service_settings SET updated_by = NULL, updated_at = NULL;
  UPDATE public.service_operating_settings SET updated_by = NULL, updated_at = NULL;

  DELETE FROM public.order_item_modifiers;
  DELETE FROM public.order_items;
  DELETE FROM public.order_events;
  DELETE FROM public.orders;
  DELETE FROM public.order_daily_counters;
  DELETE FROM public.audit_events;
  DELETE FROM public.sessions;
  DELETE FROM public.push_subscriptions;
  DELETE FROM public.otp_challenges;
  DELETE FROM public.auth_otp_security_throttles;
  DELETE FROM public.customers;

  DELETE FROM public.category_modifier_groups;
  DELETE FROM public.product_price_choices;
  DELETE FROM public.products;
  DELETE FROM public.modifier_options;
  DELETE FROM public.modifier_groups;
  DELETE FROM public.categories;

  DELETE FROM public.employees e
  WHERE NOT EXISTS (
    SELECT FROM pg_temp.baseline_administrators a WHERE a.existing_user_id = e.user_id
  );

  -- Clear incoming references to user IDs before deleting any users.
  UPDATE public.employees
  SET role = 'administrator', access_disabled_at = NULL, access_disabled_by = NULL,
      updated_at = CURRENT_TIMESTAMP
  WHERE role <> 'administrator' OR access_disabled_at IS NOT NULL;
  UPDATE public.users
  SET blocked_at = NULL, blocked_by = NULL, updated_at = CURRENT_TIMESTAMP
  WHERE blocked_at IS NOT NULL;

  DELETE FROM public.users u
  WHERE NOT EXISTS (
    SELECT FROM pg_temp.baseline_administrators a WHERE a.existing_user_id = u.id
  );

  INSERT INTO public.users AS u (name, phone_e164, account_context)
  SELECT name, phone, 'staff' FROM pg_temp.baseline_administrators
  ON CONFLICT (phone_e164, account_context) DO UPDATE
    SET name = EXCLUDED.name, updated_at = CURRENT_TIMESTAMP
    WHERE u.name IS DISTINCT FROM EXCLUDED.name;

  INSERT INTO public.employees (user_id, role)
  SELECT u.id, 'administrator'
  FROM pg_temp.baseline_administrators a
  JOIN public.users u ON u.account_context = 'staff' AND u.phone_e164 = a.phone
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.service_operating_settings (id, weekly_hours, slot_capacity)
  SELECT 1, jsonb_agg(jsonb_build_object('opensAt', '09:00', 'closesAt', '20:00')), 5
  FROM generate_series(1, 7)
  ON CONFLICT (id) DO NOTHING;

  -- Reset to the same immutable photo menu snapshot distributed in revision 0003.
  INSERT INTO public.categories (id, name, description, sort_order, is_active) VALUES
    ('30000000-0000-4000-8000-000000000001', 'Какао / шоколад', '', 0, true),
    ('30000000-0000-4000-8000-000000000002', 'Чай', '', 1, true),
    ('30000000-0000-4000-8000-000000000003', 'Не кофе', '', 2, true),
    ('30000000-0000-4000-8000-000000000004', 'Поесть', '', 3, true),
    ('30000000-0000-4000-8000-000000000005', 'Кофе классический', '', 4, true),
    ('30000000-0000-4000-8000-000000000006', 'Кофе сладкий', '', 5, true);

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
$reset$;
