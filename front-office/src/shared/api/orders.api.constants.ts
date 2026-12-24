import { relativeApiV3Path } from "./client.constants";

const ordersCollectionPath = `${relativeApiV3Path}/orders`;

export const ordersPaths = {
  active: `${ordersCollectionPath}/active`,
  activeCount: `${ordersCollectionPath}/active-count`,
  collection: ordersCollectionPath,
  details: (orderId: string) => `${ordersCollectionPath}/${orderId}`,
  cancel: (orderId: string) => `${ordersCollectionPath}/${orderId}/cancel`,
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
