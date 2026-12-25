CREATE TYPE staff_role AS ENUM ('barista', 'administrator');
CREATE TYPE auth_context AS ENUM ('customer', 'staff');
CREATE TYPE modifier_selection_type AS ENUM ('single', 'multiple');
CREATE TYPE order_stage AS ENUM ('CREATED', 'ACCEPTED', 'PREPARING', 'READY', 'ISSUED');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+7[0-9]{10}$'),
  account_context auth_context NOT NULL,
  name text CHECK (name IS NULL OR btrim(name) <> ''),
  blocked_at timestamptz,
  blocked_by uuid REFERENCES users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((blocked_at IS NULL) = (blocked_by IS NULL)),
  UNIQUE (phone_e164, account_context),
  UNIQUE (id, account_context)
);

CREATE TABLE customers (
  user_id uuid PRIMARY KEY,
  account_context auth_context GENERATED ALWAYS AS ('customer'::auth_context) STORED,
  registered_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id, account_context) REFERENCES users (id, account_context) ON DELETE RESTRICT
);

CREATE TABLE employees (
  user_id uuid PRIMARY KEY,
  account_context auth_context GENERATED ALWAYS AS ('staff'::auth_context) STORED,
  role staff_role NOT NULL,
  access_disabled_at timestamptz,
  access_disabled_by uuid REFERENCES users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((access_disabled_at IS NULL) = (access_disabled_by IS NULL)),
  FOREIGN KEY (user_id, account_context) REFERENCES users (id, account_context) ON DELETE RESTRICT
);

CREATE TABLE otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+7[0-9]{10}$'),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at timestamptz,
  sent_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  delivery text CHECK (delivery IN ('sent', 'test')),
  CHECK (expires_at > sent_at),
  CHECK (consumed_at IS NULL OR consumed_at >= sent_at)
);
CREATE UNIQUE INDEX otp_challenges_one_open_per_phone ON otp_challenges (phone_e164) WHERE consumed_at IS NULL;
CREATE INDEX otp_challenges_open_expires_at ON otp_challenges (expires_at) WHERE consumed_at IS NULL;

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  context auth_context NOT NULL,
  refresh_token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  rotated_at timestamptz,
  CHECK (expires_at > created_at),
  CHECK (revoked_at IS NULL OR revoked_at >= created_at),
  CHECK (rotated_at IS NULL OR rotated_at >= created_at),
  FOREIGN KEY (user_id, context) REFERENCES users (id, account_context) ON DELETE RESTRICT
);
CREATE INDEX sessions_user_id ON sessions (user_id);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz
);
CREATE UNIQUE INDEX categories_active_sort_order_unique ON categories (sort_order) WHERE is_active AND archived_at IS NULL;

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (btrim(name) <> ''),
  description text NOT NULL DEFAULT '',
  price integer CHECK (price IS NULL OR price >= 0),
  portion_label text CHECK (portion_label IS NULL OR btrim(portion_label) <> ''),
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  is_active boolean NOT NULL DEFAULT true,
  is_available boolean NOT NULL DEFAULT true,
  archived_at timestamptz
);
CREATE UNIQUE INDEX products_active_category_sort_order_unique ON products (category_id, sort_order) WHERE is_active AND archived_at IS NULL;

CREATE TABLE product_images (
  product_id uuid PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  webp bytea NOT NULL CHECK (octet_length(webp) > 0)
);

CREATE TABLE product_price_choices (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  portion_label text NOT NULL CHECK (portion_label ~ '[^[:space:]]' AND char_length(portion_label) <= 120),
  price integer NOT NULL CHECK (price >= 0),
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  is_available boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  UNIQUE (id, product_id)
);
CREATE UNIQUE INDEX product_price_choices_current_sort_unique ON product_price_choices (product_id, sort_order) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX product_price_choices_current_label_unique ON product_price_choices (product_id, lower(regexp_replace(btrim(portion_label), '[[:space:]]+', ' ', 'g'))) WHERE archived_at IS NULL;

CREATE TABLE modifier_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  selection_type modifier_selection_type NOT NULL,
  min_select integer NOT NULL CHECK (min_select >= 0),
  max_select integer NOT NULL CHECK (max_select >= min_select),
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  display_mode text NOT NULL DEFAULT 'buttons' CHECK (display_mode IN ('buttons','picker')),
  CHECK (selection_type <> 'single' OR max_select = 1)
);

CREATE TABLE modifier_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES modifier_groups (id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (btrim(name) <> ''),
  price_delta integer NOT NULL CHECK (price_delta >= 0),
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  is_default boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  archived_at timestamptz
);
CREATE UNIQUE INDEX modifier_options_current_sort_order_unique ON modifier_options (group_id, sort_order) WHERE archived_at IS NULL;

CREATE TABLE category_modifier_groups (
  category_id uuid NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  group_id uuid NOT NULL REFERENCES modifier_groups (id) ON DELETE RESTRICT,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  PRIMARY KEY (category_id, group_id),
  UNIQUE (category_id, sort_order)
);

CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  entity_type text NOT NULL CHECK (btrim(entity_type) <> ''),
  entity_id uuid NOT NULL,
  action text NOT NULL CHECK (btrim(action) <> ''),
  before_state jsonb NOT NULL,
  after_state jsonb NOT NULL,
  request_id text NOT NULL CHECK (btrim(request_id) <> ''),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX audit_events_actor_created_at_index ON audit_events (actor_id, created_at DESC);
CREATE INDEX audit_events_entity_created_at_index ON audit_events (entity_type, entity_id, created_at DESC);

CREATE TABLE service_settings (
  key text PRIMARY KEY CHECK (key = 'accepts_new_orders'),
  value boolean NOT NULL DEFAULT true,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
  updated_at timestamptz,
  UNIQUE (id)
);
INSERT INTO service_settings (key, value) VALUES ('accepts_new_orders', true);

-- Семь интервалов в порядке ISO: понедельник — воскресенье.
CREATE FUNCTION valid_weekly_hours(hours jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT CASE WHEN jsonb_typeof(hours) = 'array' THEN
    jsonb_array_length(hours) = 7 AND NOT EXISTS (
      SELECT FROM jsonb_array_elements(hours) AS days(day)
      WHERE (jsonb_typeof(day) = 'object'
        AND day = jsonb_build_object('opensAt', day->'opensAt', 'closesAt', day->'closesAt')
        AND (day->>'opensAt') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        AND (day->>'closesAt') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        AND day->>'opensAt' < day->>'closesAt') IS NOT TRUE
    )
  ELSE false END;
$$;

CREATE TABLE service_operating_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  weekly_hours jsonb NOT NULL CHECK (valid_weekly_hours(weekly_hours)),
  slot_capacity integer NOT NULL CHECK (slot_capacity > 0),
  updated_at timestamptz,
  updated_by uuid REFERENCES users (id) ON DELETE RESTRICT,
  CHECK ((updated_at IS NULL) = (updated_by IS NULL))
);

CREATE TABLE order_daily_counters (
  order_day date PRIMARY KEY,
  last_number smallint NOT NULL CHECK (last_number BETWEEN 1 AND 999)
);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES customers (user_id) ON DELETE RESTRICT,
  idempotency_key uuid NOT NULL,
  request_fingerprint text NOT NULL CHECK (btrim(request_fingerprint) <> ''),
  stage order_stage NOT NULL DEFAULT 'CREATED',
  rejected_at timestamptz,
  rejected_by uuid REFERENCES users (id) ON DELETE RESTRICT,
  rejection_reason text CHECK (rejection_reason IS NULL OR btrim(rejection_reason) <> ''),
  pickup_slot_start timestamptz,
  pickup_slot_end timestamptz,
  total integer NOT NULL CHECK (total >= 0),
  order_day date NOT NULL DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Moscow')::date),
  daily_number smallint NOT NULL CHECK (daily_number BETWEEN 1 AND 999),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  customer_comment text CHECK (customer_comment IS NULL OR (btrim(customer_comment) <> '' AND char_length(customer_comment) <= 300)),
  CHECK ((rejected_at IS NULL) = (rejected_by IS NULL)),
  CHECK ((rejected_at IS NULL) = (rejection_reason IS NULL)),
  CHECK (rejected_at IS NULL OR stage <> 'ISSUED'),
  CHECK ((pickup_slot_start IS NULL) = (pickup_slot_end IS NULL)),
  CHECK (pickup_slot_end = pickup_slot_start + interval '10 minutes'),
  CHECK (number = to_char(order_day, 'YYYYMMDD') || '-' || lpad(daily_number::text, 3, '0')),
  UNIQUE (customer_id, idempotency_key),
  UNIQUE (order_day, daily_number)
);
CREATE INDEX orders_stage_created_at_idx ON orders (stage, created_at, id);
CREATE INDEX orders_customer_created_at_id_desc_idx ON orders (customer_id, created_at DESC, id DESC);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  price_choice_id uuid,
  product_name text NOT NULL CHECK (btrim(product_name) <> ''),
  portion_label text CHECK (portion_label IS NULL OR btrim(portion_label) <> ''),
  quantity smallint NOT NULL CHECK (quantity >= 1),
  unit_total integer NOT NULL CHECK (unit_total >= 0),
  line_total integer NOT NULL CHECK (line_total >= 0),
  CHECK (line_total = unit_total * quantity),
  FOREIGN KEY (price_choice_id, product_id) REFERENCES product_price_choices (id, product_id) ON DELETE RESTRICT,
  UNIQUE (order_id, sort_order)
);

CREATE TABLE order_item_modifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES order_items (id) ON DELETE CASCADE,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  modifier_option_id uuid NOT NULL REFERENCES modifier_options (id) ON DELETE RESTRICT,
  modifier_name text NOT NULL CHECK (btrim(modifier_name) <> ''),
  price_delta integer NOT NULL CHECK (price_delta >= 0),
  UNIQUE (order_item_id, modifier_option_id),
  UNIQUE (order_item_id, sort_order)
);

CREATE TABLE order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  occurred_at timestamptz NOT NULL,
  from_stage order_stage NOT NULL,
  to_stage order_stage NOT NULL,
  CHECK (from_stage <> to_stage)
);
CREATE INDEX order_events_order_id_occurred_at_idx ON order_events (order_id, occurred_at, id);

CREATE TABLE push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  context auth_context NOT NULL,
  endpoint text NOT NULL CHECK (btrim(endpoint) <> ''),
  p256dh text NOT NULL CHECK (btrim(p256dh) <> ''),
  auth text NOT NULL CHECK (btrim(auth) <> ''),
  association_version uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (endpoint),
  FOREIGN KEY (user_id, context) REFERENCES users (id, account_context) ON DELETE CASCADE
);
CREATE INDEX push_subscriptions_user_id_idx ON push_subscriptions (user_id);

CREATE TABLE auth_otp_security_throttles (
  scope text NOT NULL CHECK (scope IN ('phone', 'source', 'provider')),
  throttle_key text NOT NULL,
  window_started_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  PRIMARY KEY (scope, throttle_key)
);

CREATE TABLE product_modifier_groups (
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  group_id uuid NOT NULL REFERENCES modifier_groups (id) ON DELETE RESTRICT,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  PRIMARY KEY (product_id, group_id),
  UNIQUE (product_id, sort_order)
);

-- Общие настройки категории и дополнительные группы конкретного товара.
CREATE VIEW menu_modifier_groups AS
  SELECT category_id, NULL::uuid AS product_id, group_id, sort_order
  FROM category_modifier_groups
  UNION ALL
  SELECT p.category_id, link.product_id, link.group_id, link.sort_order
  FROM product_modifier_groups link
  JOIN products p ON p.id = link.product_id
  WHERE NOT EXISTS (
    SELECT FROM category_modifier_groups c
    WHERE c.category_id = p.category_id AND c.group_id = link.group_id
  );

CREATE INDEX orders_created_at_id_idx ON orders (created_at DESC, id ASC);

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

-- Порядок действует только на включённые группы конкретного товара.
ALTER TABLE product_modifier_rules
  ADD COLUMN sort_order integer,
  ADD CONSTRAINT product_modifier_rules_position_valid CHECK (sort_order IS NULL OR (sort_order >= 0 AND NOT excluded)),
  ADD CONSTRAINT product_modifier_rules_position_unique UNIQUE (product_id, sort_order);

-- One source for the public menu, photo access and order validation.
CREATE VIEW menu_product_groups AS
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

CREATE VIEW menu_product_options AS
  SELECT g.product_id, o.group_id, o.id, o.name, o.section_id, o.sort_order,
    o.is_available, o.archived_at, COALESCE(r.price_delta,o.price_delta) AS price_delta,
    o.is_default AND COALESCE(r.price_delta,o.price_delta)=0 AS is_default
  FROM menu_product_groups g
  JOIN modifier_options o ON o.group_id=g.id
  LEFT JOIN product_option_rules r ON r.product_id=g.product_id AND r.option_id=o.id
  WHERE o.archived_at IS NULL AND NOT COALESCE(r.hidden,false);

-- Интервалы кофейни. У старых клиентов PUT без этого поля сохраняет прежние значения.
ALTER TABLE service_operating_settings
  ADD COLUMN order_reminders jsonb NOT NULL DEFAULT
    '{"firstSeconds":30,"secondSeconds":90,"criticalSeconds":180,"checkMinutes":2,"criticalMinutes":5,"pickupMinutes":2,"repeatSeconds":90,"pickupSeconds":120}'::jsonb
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
