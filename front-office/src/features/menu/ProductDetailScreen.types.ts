import type {
  PublicMenuCategory,
  PublicMenuModifierGroup,
  PublicMenuProduct,
} from "@/shared/api/public-menu.api";
import type {
  ConfiguredCartItemDraft,
  OtherCartItem,
  PricedCartItem,
} from "@/entities/customer/model/customer.types";

export interface ProductDetailScreenProps {
  category: PublicMenuCategory;
  product: PublicMenuProduct;
  cartItem?: PricedCartItem | OtherCartItem;
  submitPending?: boolean;
}

export interface ProductOptionSection {
  id: string;
  addons: boolean;
  groups: {
    group: PublicMenuModifierGroup;
    selectedIds: readonly string[];
  }[];
}

export type ProductDetailScreenEmits = {
  back: [];
  submit: [item: ConfiguredCartItemDraft, editId?: string];
};
