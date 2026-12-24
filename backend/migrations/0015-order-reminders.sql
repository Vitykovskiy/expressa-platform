-- Интервалы кофейни. У старых клиентов PUT без этого поля сохраняет прежние значения.
ALTER TABLE service_operating_settings
  ADD COLUMN order_reminders jsonb NOT NULL DEFAULT
    '{"firstSeconds":30,"secondSeconds":90,"criticalSeconds":180,"checkMinutes":2,"criticalMinutes":5,"pickupMinutes":5}'::jsonb
    CHECK (jsonb_typeof(order_reminders) = 'object');

-- Факт наступления срока не зависит от числа подписок и попыток доставки.
CREATE TABLE order_reminder_events (
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('first', 'second', 'unconfirmed', 'check', 'waiting', 'upcoming', 'pickup')),
  fired_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id, kind)
);

ALTER TABLE order_push_queue
  DROP CONSTRAINT order_push_queue_stage_check,
  ADD CHECK (stage IN ('CREATED', 'ACCEPTED', 'PREPARING', 'READY', 'ISSUED', 'REJECTED')),
  ADD COLUMN reminder_kind text,
  ADD COLUMN expires_at timestamptz,
  ADD FOREIGN KEY (order_id, reminder_kind) REFERENCES order_reminder_events(order_id, kind) ON DELETE CASCADE,
  ADD CHECK ((reminder_kind IS NULL) = (expires_at IS NULL));

CREATE INDEX orders_waiting_reminder_idx ON orders (created_at, id)
  WHERE rejected_at IS NULL AND stage IN ('CREATED', 'ACCEPTED', 'PREPARING');
