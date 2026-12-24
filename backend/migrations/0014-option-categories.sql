-- A NULL layout keeps compatibility with groups created by older administrators.
ALTER TABLE modifier_groups ADD COLUMN sections jsonb
  CHECK (sections IS NULL OR jsonb_typeof(sections) = 'array');
ALTER TABLE modifier_options ADD COLUMN section_id uuid,
  ADD COLUMN inherits_price boolean NOT NULL DEFAULT false;

CREATE TABLE product_modifier_rules (
  product_id uuid NOT NULL REFERENCES products(id),
  group_id uuid NOT NULL REFERENCES modifier_groups(id),
  excluded boolean NOT NULL DEFAULT false,
  required boolean,
  single_selection boolean,
  PRIMARY KEY (product_id, group_id)
);
CREATE TABLE product_option_rules (
  product_id uuid NOT NULL REFERENCES products(id),
  option_id uuid NOT NULL REFERENCES modifier_options(id),
  hidden boolean NOT NULL DEFAULT false,
  price_delta integer CHECK (price_delta >= 0),
  PRIMARY KEY (product_id, option_id)
);

-- One source for the public menu, photo access and order validation.
CREATE VIEW menu_product_groups AS
  SELECT p.id AS product_id, p.category_id, g.id, g.name, g.display_mode,
    CASE WHEN r.product_id IS NULL THEN g.sections ELSE COALESCE(g.sections,'[]'::jsonb) END AS sections,
    g.is_active, g.archived_at, a.sort_order, a.product_id IS NOT NULL AS additional,
    CASE WHEN r.single_selection IS NULL THEN g.selection_type
      WHEN r.single_selection THEN 'single'::modifier_selection_type
      ELSE 'multiple'::modifier_selection_type END AS selection_type,
    COALESCE(r.required::int, g.min_select) AS min_select,
    CASE WHEN r.single_selection IS NULL THEN g.max_select
      WHEN r.single_selection THEN 1 ELSE greatest(1,
        (SELECT count(*)::int FROM modifier_options o WHERE o.group_id=g.id AND o.archived_at IS NULL))
      END AS max_select
  FROM menu_modifier_groups a
  JOIN products p ON p.category_id=a.category_id AND (a.product_id IS NULL OR a.product_id=p.id)
  JOIN modifier_groups g ON g.id=a.group_id
  LEFT JOIN product_modifier_rules r ON r.group_id=g.id AND r.product_id=p.id
  WHERE NOT COALESCE(r.excluded,false) AND g.archived_at IS NULL AND p.archived_at IS NULL;

CREATE VIEW menu_product_options AS
  SELECT g.product_id, o.group_id, o.id, o.name, o.section_id, o.sort_order,
    o.is_available, o.archived_at, COALESCE(r.price_delta,o.price_delta) AS price_delta,
    o.is_default AND COALESCE(r.price_delta,o.price_delta)=0 AS is_default
  FROM menu_product_groups g
  JOIN modifier_options o ON o.group_id=g.id
  LEFT JOIN product_option_rules r ON r.product_id=g.product_id AND r.option_id=o.id
  WHERE o.archived_at IS NULL AND NOT COALESCE(r.hidden,false);

-- Convert only the original seed identities. Never infer presentation from an edited name.
WITH converted_milk AS (
  UPDATE modifier_groups g SET name='Молоко', display_mode='buttons',
    sections='[{"id":"30000000-0000-4000-8000-000000000901","name":"Альтернативное","parentId":null,"priceDelta":40,"sortOrder":1}]'
  WHERE g.id='30000000-0000-4000-8000-000000000201' AND g.sections IS NULL
    AND g.display_mode='picker' AND g.name='Альтернативное молоко'
    AND (SELECT array_agg(name ORDER BY sort_order) FROM modifier_options o
      WHERE o.group_id=g.id AND o.archived_at IS NULL) =
      ARRAY['Обычное молоко','Кокосовое молоко','Миндальное молоко','Фундучное молоко','Безлактозное молоко']
    AND (SELECT count(*) FROM modifier_options o WHERE o.group_id=g.id AND o.archived_at IS NULL
      AND o.id BETWEEN '30000000-0000-4000-8000-000000000340' AND '30000000-0000-4000-8000-000000000344')=5
    AND NOT EXISTS (SELECT FROM modifier_options o WHERE o.group_id=g.id AND o.archived_at IS NULL
      AND (o.id NOT BETWEEN '30000000-0000-4000-8000-000000000340' AND '30000000-0000-4000-8000-000000000344'
        OR o.id::text <> '30000000-0000-4000-8000-000000000' || (340+o.sort_order)::text
        OR o.price_delta<>CASE WHEN o.sort_order=0 THEN 0 ELSE 40 END))
  RETURNING g.id
)
UPDATE pg_temp.before_modifier_groups SET name='Молоко', display_mode='buttons'
WHERE id IN (SELECT id FROM converted_milk);

-- Reindex in two passes to keep the live (group_id, sort_order) index unique.
UPDATE modifier_options o SET sort_order=sort_order+10 FROM modifier_groups g
WHERE g.id=o.group_id AND g.id='30000000-0000-4000-8000-000000000201'
  AND g.sections->0->>'id'='30000000-0000-4000-8000-000000000901'
  AND o.archived_at IS NULL AND o.sort_order>0;
WITH moved_options AS (
  UPDATE modifier_options o SET sort_order=o.sort_order-9, section_id='30000000-0000-4000-8000-000000000901', inherits_price=true
  FROM modifier_groups g WHERE g.id=o.group_id AND g.id='30000000-0000-4000-8000-000000000201'
    AND g.sections->0->>'id'='30000000-0000-4000-8000-000000000901'
    AND o.archived_at IS NULL AND o.id BETWEEN '30000000-0000-4000-8000-000000000341' AND '30000000-0000-4000-8000-000000000344'
  RETURNING o.id
)
-- Сверяем итоговый сдвиг на одну позицию, не промежуточную нумерацию.
UPDATE pg_temp.before_modifier_options SET sort_order=sort_order+1
WHERE id IN (SELECT id FROM moved_options);

WITH archived_temperature AS (
  UPDATE modifier_options SET archived_at=CURRENT_TIMESTAMP
  WHERE id='30000000-0000-4000-8000-000000000309' AND group_id='30000000-0000-4000-8000-000000000208'
    AND name='Обычная' AND price_delta=0 AND archived_at IS NULL
    AND EXISTS (SELECT FROM modifier_groups g WHERE g.id=group_id AND g.name='Температура'
      AND g.min_select=0 AND g.selection_type='single' AND g.archived_at IS NULL
      AND (SELECT array_agg(o.name ORDER BY o.sort_order) FROM modifier_options o WHERE o.group_id=g.id
        AND o.archived_at IS NULL)=ARRAY['Обычная','Похолоднее','Погорячее'])
  RETURNING id
)
UPDATE pg_temp.before_modifier_options SET archived_at=CURRENT_TIMESTAMP
WHERE id IN (SELECT id FROM archived_temperature);
