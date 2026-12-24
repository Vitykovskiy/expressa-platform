-- Порядок действует только на включённые группы конкретного товара.
ALTER TABLE product_modifier_rules
  ADD COLUMN sort_order integer,
  ADD CONSTRAINT product_modifier_rules_position_valid CHECK (sort_order IS NULL OR (sort_order >= 0 AND NOT excluded)),
  ADD CONSTRAINT product_modifier_rules_position_unique UNIQUE (product_id, sort_order);

CREATE OR REPLACE VIEW menu_product_groups AS
  SELECT p.id AS product_id, p.category_id, g.id, g.name, g.display_mode,
    -- Одна лишь перестановка не переводит прежние варианты на дерево опций.
    CASE WHEN r.product_id IS NULL OR (
      r.sort_order IS NOT NULL AND r.required IS NULL AND r.single_selection IS NULL
      AND NOT EXISTS (
        SELECT FROM product_option_rules t JOIN modifier_options o ON o.id=t.option_id
        WHERE t.product_id=p.id AND o.group_id=g.id AND o.archived_at IS NULL
      )
    ) THEN g.sections ELSE COALESCE(g.sections,'[]'::jsonb) END AS sections,
    g.is_active, g.archived_at, a.sort_order, a.product_id IS NOT NULL AS additional,
    CASE WHEN r.single_selection IS NULL THEN g.selection_type
      WHEN r.single_selection THEN 'single'::modifier_selection_type
      ELSE 'multiple'::modifier_selection_type END AS selection_type,
    COALESCE(r.required::int, g.min_select) AS min_select,
    CASE WHEN r.single_selection IS NULL THEN g.max_select
      WHEN r.single_selection THEN 1 ELSE greatest(1,
        (SELECT count(*)::int FROM modifier_options o WHERE o.group_id=g.id AND o.archived_at IS NULL))
      END AS max_select,
    r.sort_order AS product_sort_order
  FROM menu_modifier_groups a
  JOIN products p ON p.category_id=a.category_id AND (a.product_id IS NULL OR a.product_id=p.id)
  JOIN modifier_groups g ON g.id=a.group_id
  LEFT JOIN product_modifier_rules r ON r.group_id=g.id AND r.product_id=p.id
  WHERE NOT COALESCE(r.excluded,false) AND g.archived_at IS NULL AND p.archived_at IS NULL;
