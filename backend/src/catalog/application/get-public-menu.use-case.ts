import type {
  CatalogCategoryCandidate,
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
    const groupsByProduct = new Map<string, PublicMenuModifierGroup[] | null>();

    for (const candidate of candidates.modifierGroups) {
      const productId = candidate.productId;
      // Старые клиенты автоматически выбирают первую опцию, в том числе платную.
      const hiddenPicker =
        !optionLists &&
        candidate.displayMode === "picker" &&
        candidate.minSelect === 0;

      if (!isPublishedCatalogEntity(candidate) || hiddenPicker) {
        continue;
      }

      const groups = groupsByProduct.get(productId);

      if (groups === null) {
        continue;
      }

      const group = createModifierGroup(
        candidate,
        candidates.modifierOptions,
        optionTree,
      );

      if (group === null) {
        // Товар с некорректной группой нельзя предложить покупателю.
        groupsByProduct.set(productId, null);
      } else if (group.options.length) {
        const productGroups = groups ?? [];

        productGroups.push(group);
        groupsByProduct.set(productId, productGroups);
      }
    }

    return {
      acceptsNewOrders: candidates.acceptsNewOrders,
      categories: candidates.categories
        .filter(isPublishedCatalogEntity)
        .map((category) =>
          createV3Category(category, candidates, groupsByProduct),
        )
        .filter((category) => category.products.length > 0),
    };
  }
}

function createV3Category(
  category: CatalogCategoryCandidate,
  candidates: PublicMenuV3Candidates,
  groupsByProduct: ReadonlyMap<string, PublicMenuModifierGroup[] | null>,
) {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    products: candidates.products
      .filter((product) => product.categoryId === category.id)
      .filter(isPublishedCatalogEntity)
      .flatMap<PublicMenuV3Product>((product) => {
        const groups = groupsByProduct.get(product.id);

        return groups === null
          ? []
          : createV3Product(product, candidates, groups ?? []);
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
  group: PublicMenuV3Candidates["modifierGroups"][number],
  options: PublicMenuV3Candidates["modifierOptions"],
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

  if (
    !isValidModifierGroup(publicGroup) ||
    (!publicGroup.sections &&
      !hasRequiredModifierDefaults(publicGroup, publicOptions)) ||
    publicOptions.filter((option) => option.isAvailable).length <
      group.minSelect
  ) {
    return null;
  }

  return publicGroup;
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
