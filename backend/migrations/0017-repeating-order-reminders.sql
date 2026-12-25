-- У прежних напоминаний и ссылок на них остаётся номер 0.
-- Новые номера сквозные для заказа, включая смену стадии.
ALTER TABLE order_push_queue
  DROP CONSTRAINT order_push_queue_order_id_reminder_kind_fkey,
  ADD COLUMN reminder_number integer NOT NULL DEFAULT 0;

ALTER TABLE order_reminder_events
  DROP CONSTRAINT order_reminder_events_pkey,
  ADD COLUMN reminder_number integer NOT NULL DEFAULT 0 CHECK (reminder_number >= 0),
  ADD PRIMARY KEY (order_id, kind, reminder_number);

CREATE UNIQUE INDEX order_reminder_sequence_idx
  ON order_reminder_events (order_id, reminder_number) WHERE reminder_number > 0;

ALTER TABLE order_push_queue
  ADD FOREIGN KEY (order_id, reminder_kind, reminder_number)
    REFERENCES order_reminder_events(order_id, kind, reminder_number) ON DELETE CASCADE;
