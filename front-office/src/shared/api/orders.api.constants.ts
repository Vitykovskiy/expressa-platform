export const ordersPaths = {
  activeCount: "../v3/orders/active-count",
  collection: "../v3/orders",
  details: (orderId: string) => `../v3/orders/${orderId}`,
  cancel: (orderId: string) => `../v3/orders/${orderId}/cancel`,
} as const;

export const ordersStatuses = {
  created: 201,
  success: 200,
} as const;

export const customerOrderStages = [
  "CREATED",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "ISSUED",
] as const;

export const ordersTimestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
