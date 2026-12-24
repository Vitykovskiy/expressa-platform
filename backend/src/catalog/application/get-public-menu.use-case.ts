import type {
  CatalogCategoryCandidate,
  CatalogCategoryModifierGroupCandidate,
  CatalogModifierGroupCandidate,
  CatalogModifierOptionCandidate,
  CatalogV3ProductCandidate,
  PublicMenuModifierGroup,
  PublicMenuModifierOption,
  PublicMenuV3,
  PublicMenuV3Product,
} from "../domain/catalog.types";
import { hasRequiredModifierDefaults } from "../domain/modifier-option-defaults";
import type {
  PublicMenuRepository,
  PublicMenuV3Candidates,
} from "./public-menu.repository.types";

export class GetPublicMenuUseCase {
  constructor(private readonly repository: PublicMenuRepository) {}

  getImage(imageId: string): Promise<Buffer | null> {
    return this.repository.findImage(imageId);
  }

  async executeV3(
    optionLists = true,
    optionTree = true,
  ): Promise<PublicMenuV3> {
    const candidates = await this.repository.findV3Candidates();
    const activeGroups = new Map(
      candidates.modifierGroups
        .filter(isPublishedCatalogEntity)
        // Старые клиенты автоматически выбирают первую опцию, в том числе платную.
        .filter(
          (group) =>
            optionLists ||
            group.displayMode !== "picker" ||
            group.minSelect > 0,
        )
        .map((group) => [
          (group.productId ?? "") + group.id,
          createModifierGroup(group, candidates.modifierOptions, optionTree),
        ]),
    );

    return {
      acceptsNewOrders: candidates.acceptsNewOrders,
      categories: candidates.categories
        .filter(isPublishedCatalogEntity)
        .map((category) => createV3Category(category, candidates, activeGroups))
        .filter((category) => category.products.length > 0),
    };
  }
}

function createV3Category(
  category: CatalogCategoryCandidate,
  candidates: PublicMenuV3Candidates,
  activeGroups: ReadonlyMap<string, PublicMenuModifierGroup | null>,
) {
  const assignments = candidates.categoryModifierGroups.filter(
    (item) => item.categoryId === category.id,
  );

  return {
    id: category.id,
    name: category.name,
    description: category.description,
    products: candidates.products
      .filter((product) => product.categoryId === category.id)
      .filter(isPublishedCatalogEntity)
      .flatMap<PublicMenuV3Product>((product) => {
        const groups = getProductModifierGroups(
          product.id,
          assignments,
          activeGroups,
        );

        return groups === null
          ? []
          : createV3Product(product, candidates, groups);
      }),
  };
}

function createV3Product(
  product: CatalogV3ProductCandidate,
  candidates: PublicMenuV3Candidates,
  modifierGroups: PublicMenuModifierGroup[],
): PublicMenuV3Product[] {
  const priceChoices = candidates.priceChoices
    .filter(
      (choice) => choice.productId === product.id && choice.archivedAt === null,
    )
    .map(({ id, portionLabel, price, isAvailable }) => ({
      id,
      portionLabel,
      price,
      isAvailable,
    }));
  const hasPriceChoices = priceChoices.length > 0;

  if (
    hasPriceChoices &&
    (product.price !== null || product.portionLabel !== null)
  ) {
    return [];
  }

  if (!hasPriceChoices && product.price === null) {
    return [];
  }

  return [
    {
      id: product.id,
      imageId: product.imageId,
      name: product.name,
      description: product.description,
      price: product.price,
      portionLabel: product.portionLabel,
      isAvailable:
        product.isAvailable &&
        (!hasPriceChoices || priceChoices.some((choice) => choice.isAvailable)),
      priceChoices,
      modifierGroups,
    },
  ];
}

function createModifierGroup(
  group: CatalogModifierGroupCandidate,
  options: CatalogModifierOptionCandidate[],
  optionTree: boolean,
): PublicMenuModifierGroup | null {
  const publicOptions = options
    .filter(
      (option) =>
        option.productId === group.productId &&
        option.groupId === group.id &&
        option.archivedAt === null,
    )
    .map(toPublicModifierOption);
  const publicGroup: PublicMenuModifierGroup = {
    id: group.id,
    name: group.name,
    displayMode: group.displayMode,
    selectionType: group.selectionType,
    minSelect: group.minSelect,
    maxSelect: group.maxSelect,
    options: publicOptions,
    sections: optionTree ? group.sections : undefined,
  };

  return isValidModifierGroup(publicGroup) ? publicGroup : null;
}

function getProductModifierGroups(
  productId: string,
  assignments: CatalogCategoryModifierGroupCandidate[],
  activeGroups: ReadonlyMap<string, PublicMenuModifierGroup | null>,
): PublicMenuModifierGroup[] | null {
  const groups: PublicMenuModifierGroup[] = [];

  for (const assignment of assignments) {
    if (
      assignment.productId !== undefined &&
      assignment.productId !== productId
    ) {
      continue;
    }

    const group = activeGroups.get(
      (assignment.productId ?? "") + assignment.groupId,
    );

    if (group === undefined) {
      continue;
    }

    if (
      group === null ||
      (!group.sections && !hasRequiredModifierDefaults(group, group.options))
    ) {
      return null;
    }

    if (group.options.filter((o) => o.isAvailable).length < group.minSelect) {
      return null;
    }

    if (group.options.length) {
      groups.push(group);
    }
  }

  return groups;
}

function isPublishedCatalogEntity(candidate: {
  isActive: boolean;
  archivedAt: Date | null;
}): boolean {
  return candidate.isActive && candidate.archivedAt === null;
}

function isValidModifierGroup(group: PublicMenuModifierGroup): boolean {
  if (
    !Number.isInteger(group.minSelect) ||
    !Number.isInteger(group.maxSelect) ||
    group.minSelect < 0 ||
    group.maxSelect < group.minSelect ||
    (group.selectionType === "single" && group.maxSelect !== 1)
  ) {
    return false;
  }

  return group.options.every(
    (option) => Number.isInteger(option.priceDelta) && option.priceDelta >= 0,
  );
}

function toPublicModifierOption(
  option: CatalogModifierOptionCandidate,
): PublicMenuModifierOption {
  return {
    id: option.id,
    name: option.name,
    priceDelta: option.priceDelta,
    sectionId: option.sectionId,
    sortOrder: option.sortOrder,
    isDefault: option.isDefault,
    isAvailable: option.isAvailable,
  };
}
