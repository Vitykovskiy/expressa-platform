import type {
  orderStages,
  orderTransitions,
} from "./order-lifecycle.constants";
import type { OrderSnapshotItem } from "./order.types";

export type OrderStage = (typeof orderStages)[number];
export type OrderTransitionAction = keyof typeof orderTransitions;

import type { OrderMetadata } from "./order-metadata.types";

export type OrderQueueItem = OrderMetadata & {
  id: string;
  number: string;
  createdAt: Date;
  total: number;
  stage: OrderStage;
};

export type OrderEvent = {
  actorId: string;
  actorName: string | null;
  occurredAt: Date;
  from: OrderStage;
  to: OrderStage;
};

export type OrderPickupMode = "scheduled" | "asap";

export type OrderDetails = OrderQueueItem & {
  pickupMode: OrderPickupMode | null;
  customer: { id: string; phoneE164: string; name?: string | null };
  snapshot: readonly OrderSnapshotItem[];
  events: readonly OrderEvent[];
};
