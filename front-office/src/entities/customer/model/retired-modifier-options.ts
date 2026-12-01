const retiredZeroPriceModifierIds = new Set([
  "10000000-0000-4000-8000-000000000312",
  "10000000-0000-4000-8000-000000000314",
]);

export function isRetiredModifierOption(
  id: string,
  priceDelta: number,
): boolean {
  return priceDelta === 0 && retiredZeroPriceModifierIds.has(id);
}
