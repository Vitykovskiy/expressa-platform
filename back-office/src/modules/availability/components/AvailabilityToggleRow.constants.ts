import type { AvailabilityPendingChange } from "../availability.types";

export const AVAILABILITY_PENDING_STATUS: Readonly<
  Record<AvailabilityPendingChange["phase"], string>
> = {
  sending: "Сохраняем…",
  refreshing: "Обновляем доступность…",
};
