import { menuAddons, menuCategories } from "./seed-catalog.constants";
import type { CatalogSeed } from "./seed.types";

function menuId(id: number): string {
  return `30000000-0000-4000-8000-${id.toString().padStart(12, "0")}`;
}

function buildCatalogSeed(): CatalogSeed {
  const products: CatalogSeed["products"][number][] = [];
  const productPriceChoices: CatalogSeed["productPriceChoices"][number][] = [];

  for (const [categoryId, , entries] of menuCategories) {
    for (const [sortOrder, entry] of entries.entries()) {
      const [id, name, description, price] = entry;
      const productId = menuId(id);
      const hasPriceChoices = entry.length === 5;

      products.push({
        id: productId,
        categoryId: menuId(categoryId),
        name,
        description,
        portionLabel: hasPriceChoices ? null : price[0],
        price: hasPriceChoices ? null : price[1],
        sortOrder,
        isActive: true,
        isAvailable: true,
      });

      if (!hasPriceChoices) {
        continue;
      }

      const [, , , smaller, larger] = entry;

      for (const [choiceIndex, [portionLabel, choicePrice]] of [
        smaller,
        larger,
      ].entries()) {
        productPriceChoices.push({
          id: menuId(id * 10 + choiceIndex + 1),
          productId,
          portionLabel,
          price: choicePrice,
          sortOrder: choiceIndex,
          isAvailable: true,
        });
      }
    }
  }

  return {
    categories: menuCategories.map(([id, name], sortOrder) => ({
      id: menuId(id),
      name,
      description: "",
      sortOrder,
      isActive: true,
    })),
    products,
    productPriceChoices,
    modifierGroups: menuAddons.map(([id, , name]) => ({
      id: menuId(id),
      name,
      selectionType: "single",
      minSelect: 0,
      maxSelect: 1,
      isActive: true,
    })),
    modifierOptions: menuAddons.map(
      ([groupId, id, groupName, priceDelta, optionName = groupName]) => ({
        id: menuId(id),
        groupId: menuId(groupId),
        name: optionName,
        priceDelta,
        sortOrder: 0,
        isDefault: true,
        isAvailable: true,
      }),
    ),
    categoryModifierGroups: [],
  };
}

export const catalogSeed = buildCatalogSeed();
