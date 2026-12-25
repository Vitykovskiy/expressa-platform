-- Точные интервалы в секундах. pickupMinutes сохраняем для прежней админки.
ALTER TABLE service_operating_settings
  ALTER COLUMN order_reminders SET DEFAULT
    '{"firstSeconds":30,"secondSeconds":90,"criticalSeconds":180,"checkMinutes":2,"criticalMinutes":5,"pickupMinutes":2,"repeatSeconds":90,"pickupSeconds":120}'::jsonb;

-- Меняем только прежнюю стандартную пару. До 0017 интервал определялся
-- разницей двух сроков. Остальные настройки кофейни остаются прежними.
WITH changed AS (
  UPDATE service_operating_settings
     SET order_reminders = order_reminders ||
       '{"repeatSeconds":90,"pickupSeconds":120,"pickupMinutes":2}'::jsonb
   WHERE NOT (order_reminders ? 'pickupSeconds')
     AND order_reminders @> '{"pickupMinutes":5}'::jsonb
     AND coalesce((order_reminders->>'repeatSeconds')::integer,
                  (order_reminders->>'secondSeconds')::integer -
                  (order_reminders->>'firstSeconds')::integer) = 60
   RETURNING id
)
UPDATE pg_temp.before_service_operating_settings
   SET order_reminders = order_reminders ||
     '{"repeatSeconds":90,"pickupSeconds":120,"pickupMinutes":2}'::jsonb
 WHERE id IN (SELECT id FROM changed);
