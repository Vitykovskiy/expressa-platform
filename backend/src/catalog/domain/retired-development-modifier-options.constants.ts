// Эти нулевые варианты могли попасть в заказ до обновления каталога.
export const retiredDevelopmentModifierOptions = [
  {
    id: "10000000-0000-4000-8000-000000000312",
    groupId: "10000000-0000-4000-8000-000000000203",
    name: "Обычный кофе",
    priceDelta: 0,
    isDefault: false,
    isAvailable: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000314",
    groupId: "10000000-0000-4000-8000-000000000208",
    name: "Без дополнительного шота",
    priceDelta: 0,
    isDefault: false,
    isAvailable: true,
  },
] as const;
