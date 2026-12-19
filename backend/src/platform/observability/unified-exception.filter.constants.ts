import { HttpStatus } from "@nestjs/common";
import type { StructuredErrorResponse } from "./unified-exception.filter.types";

export const priceChoiceAvailabilityPath =
  /^\/api\/v3\/backoffice\/availability\/price-choice\/[^/]+\/?$/i;

export const invalidPriceChoiceAvailabilityRequest: StructuredErrorResponse = {
  code: "VALIDATION_ERROR",
  message: "Invalid catalog command",
  details: { fields: [{ path: "request", reason: "Must be a valid request" }] },
};

export const clientMessages: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: "Bad request",
  [HttpStatus.UNAUTHORIZED]: "Unauthorized",
  [HttpStatus.FORBIDDEN]: "Forbidden",
  [HttpStatus.NOT_FOUND]: "Not found",
  [HttpStatus.CONFLICT]: "Conflict",
  [HttpStatus.PAYLOAD_TOO_LARGE]: "Payload too large",
  [HttpStatus.TOO_MANY_REQUESTS]: "Too many requests",
  [HttpStatus.SERVICE_UNAVAILABLE]: "Service unavailable",
};
