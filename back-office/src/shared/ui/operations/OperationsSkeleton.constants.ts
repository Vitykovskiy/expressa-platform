// Первичная проверка сеанса и чтение раздела используют одну форму будущего содержимого.
export const SKELETON_SHAPES = {
  cards: { variant: "cards", count: 2 },
  card: { variant: "cards", count: 1 },
  rows: { variant: "rows", count: 4 },
  fields: { variant: "fields", count: 3 },
} as const;
