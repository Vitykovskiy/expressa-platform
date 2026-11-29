import type { PublicMenuCategory } from "@/shared/api/public-menu.api";

export interface MenuGroupScreenProps {
  category?: PublicMenuCategory;
}

export type MenuGroupScreenEmits = {
  returnToMenu: [];
  selectProduct: [productId: string];
};

export interface MenuGroupScrollHandle {
  getScrollTop(): number;
  restoreScrollTop(scrollTop: number): void;
}
