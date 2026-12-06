import type { CartItem } from "@/entities/customer/model/customer.types";

export interface PreparedOrderRepeat {
  orderId: string;
  items: CartItem[];
  isCurrent: () => boolean;
}
