import type { checkoutPostgresClient } from "../../platform/database/postgres-client-lease";
import type {
  OtpReservationRateLimit,
  PreparedOtpDelivery,
} from "../application/auth-repository.types";

export type DatabaseRow = Record<string, unknown>;

export type AuthClientLease = Awaited<
  ReturnType<typeof checkoutPostgresClient>
>;

export type StaffOtpReservation =
  | { status: "recipient_refused" }
  | OtpReservationRateLimit
  | { status: "created"; delivery: PreparedOtpDelivery };
