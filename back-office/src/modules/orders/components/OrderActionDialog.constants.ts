import { ORDER_CANCEL_ACTION_LABEL } from "../orders.constants";
import type {
  OrderActionDialogCopy,
  OrderActionDialogProps,
} from "./OrderActionDialog.types";

export const ORDER_DIALOG_COPY = {
  reject: {
    title: ORDER_CANCEL_ACTION_LABEL,
    description: "Укажите причину отмены заказа",
  },
  issue: {
    title: "Выдать заказ",
    description:
      "Убедитесь, что заказ оплачен на кассе, и передайте его клиенту.",
  },
} as const satisfies Readonly<
  Record<NonNullable<OrderActionDialogProps["mode"]>, OrderActionDialogCopy>
>;
