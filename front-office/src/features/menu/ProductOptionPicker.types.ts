import type { PublicMenuModifierGroup } from "@/shared/api/public-menu.api";

export type ProductOptionPickerProps = {
  group: PublicMenuModifierGroup;
  selected: readonly string[];
  disabled: boolean;
};
