import type {
  CatalogCategoryCandidate,
  CatalogCategoryModifierGroupCandidate,
  CatalogModifierGroupCandidate,
  CatalogModifierOptionCandidate,
  CatalogProductCandidate,
  CatalogV3Candidates,
} from "../domain/catalog.types";

export type AdminCatalogCandidates = {
  categories: CatalogCategoryCandidate[];
  products: CatalogProductCandidate[];
  modifierGroups: CatalogModifierGroupCandidate[];
  modifierOptions: CatalogModifierOptionCandidate[];
  categoryModifierGroups: CatalogCategoryModifierGroupCandidate[];
  priceChoices: AvailabilityPriceChoiceCandidate[];
  intake: ServiceIntake;
};

export type AvailabilityPriceChoiceCandidate = {
  id: string;
  productId: string;
  portionLabel: string;
  price: number;
  sortOrder: number;
  isAvailable: boolean;
};

export type ServiceIntake = {
  acceptsNewOrders: boolean;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: Date | null;
};
export type AvailabilityEntityType = "product" | "modifier" | "price_choice";
export type AvailabilityTarget = {
  type: AvailabilityEntityType;
  id: string;
  isAvailable: boolean;
};
export type AvailabilityCommand = AvailabilityTarget & {
  actorId: string;
  requestId: string;
};
export type ServiceIntakeCommand = {
  acceptsNewOrders: boolean;
  actorId: string;
  requestId: string;
};

export interface AdminCatalogRepository {
  findCandidates(): Promise<AdminCatalogCandidates>;
  findV3Candidates(): Promise<AdminCatalogV3Candidates>;
  findImage(imageId: string): Promise<Buffer | null>;
}
export type AdminCatalogV3Candidates = CatalogV3Candidates;

export interface AvailabilityRepository {
  updateAvailability(command: AvailabilityCommand): Promise<AvailabilityTarget>;
  updateServiceIntake(command: ServiceIntakeCommand): Promise<ServiceIntake>;
}
