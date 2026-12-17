import type { AccessTokenSource } from "../../shared/api/request.types";

export interface PushProof {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
}

export type PushInspection =
  | { readonly association: "none"; readonly version: null }
  | { readonly association: "current" | "other"; readonly version: string };

export type InspectedPushSubscription =
  | (PushInspection & { readonly proof: PushProof })
  | {
      readonly association: "none";
      readonly version: null;
      readonly proof: null;
    };

export type PushOutcome<T> =
  | { readonly kind: "confirmed"; readonly value: T }
  | { readonly kind: "expired" }
  | { readonly kind: "refused" }
  | { readonly kind: "unknown" };

export interface PushContext {
  readonly identityId: string;
  readonly accessToken: AccessTokenSource;
}

export interface PushCommand {
  readonly action: "enable" | "disable";
  readonly proof: PushProof;
  readonly expectedVersion: string | null;
}
