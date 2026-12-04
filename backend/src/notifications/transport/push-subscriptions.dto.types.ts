import type { PushSubscriptionProof } from "../domain/push-subscription-proof.types";

export type PushPublicKeyDto = { publicKey: string };
export type PushAssociationRequest = {
  proof: PushSubscriptionProof;
  action: "enable" | "transfer";
  expectedVersion: string | null;
};
export type PushAssociationResponseDto = {
  association: "current";
  version: string;
};
export type PushAssociationDeleteRequest = {
  proof: PushSubscriptionProof;
  expectedVersion: string;
};
export type PushSubscriptionInspectionDto = {
  association: "none" | "current" | "other";
  version: string | null;
};
