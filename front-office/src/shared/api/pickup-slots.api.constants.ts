import { ordersPaths } from "./orders.api.constants";

export const pickupSlotsPath = `${ordersPaths.collection}/pickup-slots`;
export const pickupSlotDurationMinutes = 10;
export const pickupSlotDurationMs = pickupSlotDurationMinutes * 60 * 1000;
