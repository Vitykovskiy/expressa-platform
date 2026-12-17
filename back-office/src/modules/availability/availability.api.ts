import type { AccessTokenSource } from "../../shared/api/request.types";
import { requestApi } from "../../shared/api/request";
import { isStaffAccessDenied } from "../../shared/api/http-error";
import {
  AVAILABILITY_ENDPOINT,
  INTAKE_ENDPOINT,
  PRICE_CHOICE_AVAILABILITY_ENDPOINT,
} from "./availability.constants";
import {
  confirmsAvailabilityChange,
  parseAvailability,
} from "./availability.dto";
import { mapAvailability } from "./availability.mapper";
import type {
  AvailabilityChangeOutcome,
  AvailabilityReadOutcome,
  AvailabilityTarget,
} from "./availability.types";

export async function readAvailability(
  accessToken: AccessTokenSource,
  signal: AbortSignal,
): Promise<AvailabilityReadOutcome> {
  const result = await requestApi(AVAILABILITY_ENDPOINT, {
    method: "GET",
    accessToken,
    signal,
  });

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind !== "http" || result.status !== 200) {
    return { kind: "failed" };
  }

  const dto = parseAvailability(result.body);

  if (dto === null) {
    return { kind: "failed" };
  }

  return { kind: "loaded", groups: mapAvailability(dto) };
}

export async function changeAvailability(
  accessToken: AccessTokenSource,
  target: AvailabilityTarget,
  available: boolean,
  signal: AbortSignal,
): Promise<AvailabilityChangeOutcome> {
  const endpoint = availabilityChangeEndpoint(target);
  const result = await requestApi(endpoint, {
    method: "PATCH",
    accessToken,
    signal,
    body:
      target.type === "intake"
        ? { acceptsNewOrders: available }
        : { isAvailable: available },
  });

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  // Отмена ожидания записи не доказывает, что сервер её не применил.
  // Успех требует корректного ответа с нужной целью и значением.
  if (
    result.kind === "http" &&
    result.status === 200 &&
    confirmsAvailabilityChange(result.body, target, available)
  ) {
    return { kind: "confirmed" };
  }

  return { kind: "failed" };
}

function availabilityChangeEndpoint(target: AvailabilityTarget): string {
  switch (target.type) {
    case "intake":
      return INTAKE_ENDPOINT;
    case "price-choice":
      return `${PRICE_CHOICE_AVAILABILITY_ENDPOINT}/${encodeURIComponent(target.id)}`;
    case "modifier":
    case "product":
      return `${AVAILABILITY_ENDPOINT}/${target.type}/${encodeURIComponent(target.id)}`;
  }
}
