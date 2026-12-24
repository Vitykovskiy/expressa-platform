export function calculateCartLineTotal(
  unitTotal: number,
  quantity: number,
): number {
  return unitTotal * quantity;
}

export function getCartItemTotals(unitTotal: number, quantity: number) {
  const lineTotal = calculateCartLineTotal(unitTotal, quantity);

  return { lineTotalRub: lineTotal, unitTotal, lineTotal };
}
