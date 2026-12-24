import type { CatalogData, CatalogProduct } from "./catalog.types";
import type { MenuLists, ProductLine } from "./catalog.mapper.types";

function prices(product: CatalogProduct): ProductLine["prices"] {
  // У неактивной заготовки может ещё не быть цены или размеров.
  const rows = product.priceChoices.length
    ? [...product.priceChoices].sort((a, b) => a.sortOrder - b.sortOrder)
    : [product];

  return rows.map((row) => ({
    id: row.id,
    size: row.portionLabel,
    amount:
      row.price === null ? null : row.price.toLocaleString("ru-RU") + "\u00a0₽",
  }));
}

export function mapCatalogLists(data: CatalogData): MenuLists {
  const categories = [...data.categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((category) => ({
      id: category.id,
      name: category.name,
      products: data.products
        .filter((item) => item.categoryId === category.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item) => ({
          id: item.id,
          name: item.name,
          prices: prices(item),
        })),
    }));
  const optionGroups = data.modifierGroups.map((group) => ({
    id: group.id,
    name: group.name,
    count: data.modifierOptions.filter((option) => option.groupId === group.id)
      .length,
  }));

  return { categories, optionGroups };
}

function normalize(text: string) {
  return text.toLowerCase().replaceAll("ё", "е");
}

export function filterCatalog(lists: MenuLists, query: string): MenuLists {
  if (!query.trim()) {
    return lists;
  }

  const words = normalize(query.trim()).split(/\s+/);
  const matches = (text: string) => {
    const value = normalize(text);

    return words.every((word) => value.includes(word));
  };

  const categories = lists.categories.flatMap((category) => {
    if (matches(category.name)) {
      return [category];
    }

    // Объём и цена из одного запроса должны относиться к одному размеру.
    const products = category.products.filter((item) => {
      const name = category.name + " " + item.name;

      return (
        matches(name) ||
        item.prices.some((row) =>
          matches(
            [name, row.size, row.amount?.replaceAll("\u00a0", "")].join(" "),
          ),
        )
      );
    });

    return products.length ? [{ ...category, products }] : [];
  });

  return {
    categories,
    optionGroups: lists.optionGroups.filter((group) => matches(group.name)),
  };
}
