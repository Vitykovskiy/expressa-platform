import {
  menuAddons,
  milkOptions,
  cocoaOptions,
  menuCategories,
  menuCategoryOptionGroups,
  menuSugarGroupId,
  menuSugarOptions,
  temperatureGroupId,
  temperatureOptions,
  syrupGroupId,
  syrupFlavours,
} from "./seed-catalog.constants";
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
    productModifierGroups: [
      { productId: menuId(101), groupId: menuId(209), sortOrder: 0 },
    ],
    modifierGroups: [
      {
        id: menuId(201),
        name: "Молоко",
        sections: [
          {
            id: menuId(901),
            parentId: null,
            name: "Альтернативное",
            priceDelta: 40,
            sortOrder: 1,
          },
        ],
        selectionType: "single",
        minSelect: 1,
        maxSelect: 1,
        isActive: true,
      },
      {
        id: menuId(209),
        name: "Сладость",
        selectionType: "single",
        minSelect: 1,
        maxSelect: 1,
        isActive: true,
      },
      ...menuAddons.map(([id, , name]) => ({
        id: menuId(id),
        name,
        selectionType: "single" as const,
        minSelect: 0,
        maxSelect: 1,
        isActive: true,
      })),
      {
        id: menuId(syrupGroupId),
        name: "Сиропы",
        displayMode: "picker",
        selectionType: "multiple",
        minSelect: 0,
        maxSelect: syrupFlavours.length,
        isActive: true,
      },
      {
        id: menuId(temperatureGroupId),
        sections: [],
        name: "Температура",
        selectionType: "single",
        minSelect: 0,
        maxSelect: 1,
        isActive: true,
      },
      {
        id: menuId(menuSugarGroupId),
        name: "Сахар",
        selectionType: "single",
        minSelect: 1,
        maxSelect: 1,
        isActive: true,
      },
    ],
    modifierOptions: [
      ...milkOptions.map((name, sortOrder) => ({
        id: menuId(340 + sortOrder),
        groupId: menuId(201),
        sectionId: sortOrder === 0 ? undefined : menuId(901),
        name,
        priceDelta: sortOrder === 0 ? 0 : 40,
        sortOrder: sortOrder === 0 ? 0 : sortOrder + 1,
        isDefault: sortOrder === 0,
        isAvailable: true,
      })),
      ...cocoaOptions.map((name, sortOrder) => ({
        id: menuId(345 + sortOrder),
        groupId: menuId(209),
        name,
        priceDelta: 0,
        sortOrder,
        isDefault: sortOrder === 0,
        isAvailable: true,
      })),
      ...menuAddons.map(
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
      ...syrupFlavours.map(([id, name, priceDelta], sortOrder) => ({
        id: menuId(id),
        groupId: menuId(syrupGroupId),
        name,
        priceDelta,
        sortOrder,
        isDefault: sortOrder === 0,
        isAvailable: true,
      })),
      ...temperatureOptions.map((name, sortOrder) => ({
        id: menuId(310 + sortOrder),
        groupId: menuId(temperatureGroupId),
        name,
        priceDelta: 0,
        sortOrder: sortOrder + 1,
        isDefault: false,
        isAvailable: true,
      })),
      ...menuSugarOptions.map(([id, name], sortOrder) => ({
        id: menuId(id),
        groupId: menuId(menuSugarGroupId),
        name,
        priceDelta: 0,
        sortOrder,
        isDefault: sortOrder === 0,
        isAvailable: true,
      })),
    ],
    categoryModifierGroups: menuCategoryOptionGroups.flatMap(
      ([categoryId, groupIds]) =>
        groupIds.map((groupId, sortOrder) => ({
          categoryId: menuId(categoryId),
          groupId: menuId(groupId),
          sortOrder,
        })),
    ),
  };
}

export const catalogSeed = buildCatalogSeed();
