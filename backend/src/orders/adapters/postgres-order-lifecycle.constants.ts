export const customerOrderHeaderColumns =
  "id, number, created_at, total, stage, customer_comment, pickup_slot_start, pickup_slot_end, rejected_at, rejection_reason, rejected_by";

export const staffOrderHeaderColumns = `orders.id, orders.number, orders.created_at, orders.total, orders.stage,
  orders.customer_comment, orders.pickup_slot_start, orders.pickup_slot_end, orders.request_fingerprint,
  orders.rejected_at, orders.rejection_reason, orders.rejected_by,
  users.id AS customer_id, users.phone_e164 AS customer_phone_e164, users.name AS customer_name`;

export const staffOrderEventColumns =
  "e.actor_id, u.name AS actor_name, e.occurred_at, e.from_stage, e.to_stage";

export const staffOrderEventSequenceSql =
  "e.occurred_at ASC, CASE e.from_stage WHEN 'CREATED' THEN 0 WHEN 'ACCEPTED' THEN 1 WHEN 'PREPARING' THEN 2 WHEN 'READY' THEN 3 ELSE 4 END ASC, e.id ASC";
