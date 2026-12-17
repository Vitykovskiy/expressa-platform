DO $assign$
DECLARE
  cocoa_category constant uuid := '30000000-0000-4000-8000-000000000001';
  tea_category constant uuid := '30000000-0000-4000-8000-000000000002';
  non_coffee_category constant uuid := '30000000-0000-4000-8000-000000000003';
  food_category constant uuid := '30000000-0000-4000-8000-000000000004';
  classic_coffee_category constant uuid := '30000000-0000-4000-8000-000000000005';
  sweet_coffee_category constant uuid := '30000000-0000-4000-8000-000000000006';
  milk_group constant uuid := '30000000-0000-4000-8000-000000000201';
  decaf_group constant uuid := '30000000-0000-4000-8000-000000000202';
  syrup_group constant uuid := '30000000-0000-4000-8000-000000000203';
  marshmallow_group constant uuid := '30000000-0000-4000-8000-000000000204';
  water_group constant uuid := '30000000-0000-4000-8000-000000000205';
  espresso_shot_group constant uuid := '30000000-0000-4000-8000-000000000206';
  sugar_group constant uuid := '30000000-0000-4000-8000-000000000207';
  menu_categories constant uuid[] := ARRAY[
    cocoa_category, tea_category, non_coffee_category, food_category, classic_coffee_category, sweet_coffee_category
  ];
  assigned_addon_groups constant uuid[] := ARRAY[
    milk_group, decaf_group, syrup_group, marshmallow_group, espresso_shot_group
  ];
  managed_groups constant uuid[] := assigned_addon_groups || sugar_group;
BEGIN
  IF (SELECT count(*) FROM public.categories
      WHERE id = ANY (menu_categories) AND is_active AND archived_at IS NULL) <> cardinality(menu_categories)
     OR (SELECT count(*) FROM public.modifier_groups
         WHERE id = ANY (assigned_addon_groups) AND is_active AND archived_at IS NULL) <> cardinality(assigned_addon_groups)
  THEN
    RAISE EXCEPTION 'Menu option assignment requires the active photo menu categories and add-on groups';
  END IF;

  INSERT INTO public.modifier_groups (id, name, selection_type, min_select, max_select, is_active)
  VALUES (sugar_group, 'Сахар', 'single', 1, 1, true);

  INSERT INTO public.modifier_options (id, group_id, name, price_delta, sort_order, is_default, is_available)
  VALUES
    ('30000000-0000-4000-8000-000000000307', sugar_group, 'С сахаром', 0, 0, true, true),
    ('30000000-0000-4000-8000-000000000308', sugar_group, 'Без сахара', 0, 1, false, true);

  CREATE TEMP TABLE approved_menu_option_links ON COMMIT DROP AS
    SELECT assignment.category_id, groups.group_id, groups.position
    FROM (VALUES
      (cocoa_category, ARRAY[milk_group, marshmallow_group]),
      (tea_category, ARRAY[sugar_group]),
      (classic_coffee_category, ARRAY[sugar_group, milk_group, decaf_group, syrup_group, espresso_shot_group]),
      (sweet_coffee_category, ARRAY[sugar_group, milk_group, decaf_group, syrup_group, espresso_shot_group])
    ) AS assignment(category_id, group_ids)
    CROSS JOIN LATERAL unnest(assignment.group_ids) WITH ORDINALITY AS groups(group_id, position);

  -- Remove only superseded assignments from the preservation baseline.
  WITH removed_links AS (
    DELETE FROM public.category_modifier_groups AS link
    WHERE link.group_id = water_group
       OR (link.category_id = ANY (menu_categories)
           AND link.group_id = ANY (managed_groups)
           AND NOT EXISTS (
             SELECT FROM pg_temp.approved_menu_option_links AS approved
             WHERE approved.category_id = link.category_id AND approved.group_id = link.group_id
           ))
    RETURNING category_id, group_id
  )
  DELETE FROM pg_temp.before_category_modifier_groups AS previous
  USING removed_links AS removed
  WHERE previous.category_id = removed.category_id AND previous.group_id = removed.group_id;

  INSERT INTO public.category_modifier_groups (category_id, group_id, sort_order)
  SELECT approved.category_id, approved.group_id,
         COALESCE(last_assignment.sort_order, -1)
           + row_number() OVER (PARTITION BY approved.category_id ORDER BY approved.position)
  FROM pg_temp.approved_menu_option_links AS approved
  CROSS JOIN LATERAL (
    SELECT max(link.sort_order) AS sort_order
    FROM public.category_modifier_groups AS link
    WHERE link.category_id = approved.category_id
  ) AS last_assignment
  WHERE NOT EXISTS (
    SELECT FROM public.category_modifier_groups AS link
    WHERE link.category_id = approved.category_id AND link.group_id = approved.group_id
  );
END;
$assign$;
