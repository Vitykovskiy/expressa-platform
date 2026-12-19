-- Разные цены для проверки расчёта на development. Не меняем настроенные опции.
WITH sample(id, name, price_delta) AS (
  VALUES
    ('30000000-0000-4000-8000-000000000322'::uuid, 'Солёная карамель', 40),
    ('30000000-0000-4000-8000-000000000324'::uuid, 'Шоколадный трюфель', 50)
), changed AS (
  UPDATE modifier_options AS option
  SET price_delta = sample.price_delta
  FROM sample
  WHERE current_setting('expressa.target', true) = 'development'
    AND option.id = sample.id AND option.name = sample.name
    AND option.group_id = '30000000-0000-4000-8000-000000000203'
    AND option.price_delta = 30 AND option.archived_at IS NULL
  RETURNING option.id, option.price_delta
)
UPDATE pg_temp.before_modifier_options AS original
SET price_delta = changed.price_delta
FROM changed WHERE original.id = changed.id;
