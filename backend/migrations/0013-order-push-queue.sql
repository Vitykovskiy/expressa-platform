CREATE TABLE order_push_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES push_subscriptions (id) ON DELETE CASCADE,
  subscription_version uuid NOT NULL,
  stage text NOT NULL CHECK (stage IN ('CREATED', 'ACCEPTED', 'READY', 'ISSUED', 'REJECTED')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  next_attempt_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  failed_at timestamptz,
  UNIQUE (order_id, subscription_id, stage)
);
CREATE INDEX order_push_queue_due_idx ON order_push_queue (next_attempt_at, id) WHERE failed_at IS NULL;

-- Смена статуса и постановка в очередь фиксируются одной транзакцией.
CREATE FUNCTION enqueue_order_push() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  event_stage text := NEW.stage::text;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.stage = NEW.stage AND OLD.rejected_at IS NOT DISTINCT FROM NEW.rejected_at THEN
    RETURN NEW;
  END IF;

  DELETE FROM order_push_queue WHERE order_id = NEW.id;
  IF NEW.rejected_at IS NOT NULL THEN
    IF NEW.rejected_by = NEW.customer_id THEN
      RETURN NEW;
    END IF;
    event_stage := 'REJECTED';
  ELSIF NEW.stage = 'PREPARING' THEN
    RETURN NEW;
  END IF;

  INSERT INTO order_push_queue (order_id, subscription_id, subscription_version, stage)
  SELECT NEW.id, s.id, s.association_version, event_stage
  FROM push_subscriptions s
  JOIN users u ON u.id = s.user_id
  WHERE (event_stage = 'CREATED' AND s.context = 'staff' AND u.blocked_at IS NULL
      AND EXISTS (SELECT FROM employees e WHERE e.user_id = s.user_id AND e.access_disabled_at IS NULL))
    OR (event_stage <> 'CREATED' AND s.context = 'customer' AND s.user_id = NEW.customer_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER order_push_on_change
  AFTER INSERT OR UPDATE OF stage, rejected_at ON orders
  FOR EACH ROW EXECUTE FUNCTION enqueue_order_push();
