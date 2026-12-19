-- Параметры — WebP из seed-data/coffee. Контрольные суммы входят в историю
-- ревизии. При подмене файла NOT NULL прерывает загрузку неправильного фото.
WITH photos(id, name, webp, checksum) AS (
  VALUES
    ('30000000-0000-4000-8000-000000000121'::uuid, 'Американо', $1::bytea,
     '865461fdbfc83c285658e8ded8582bd95ed1c61a948a8825007cfa6f4a53632b'),
    ('30000000-0000-4000-8000-000000000122'::uuid, 'Фильтр-кофе', $2::bytea,
     'bdb20317b29c6c1e86dd2055f34a9e3e3c280f6351ac50f566aa269085609684'),
    ('30000000-0000-4000-8000-000000000124'::uuid, 'Капучино', $3::bytea,
     '471206168628b1d0fc23dd916e6df339ce05e3ddfefc72941035acba13b3fb0e')
)
INSERT INTO product_images (product_id, webp)
SELECT p.id, CASE WHEN sha256(photo.webp) = decode(photo.checksum, 'hex') THEN photo.webp END
FROM photos photo
JOIN products p ON p.id = photo.id AND p.name = photo.name
WHERE p.archived_at IS NULL
  AND current_setting('expressa.target', true) IN ('development', 'local', 'test')
ON CONFLICT (product_id) DO NOTHING;
