import { Phone, UserRound } from "lucide-vue-next";
import type { AuthScreenPresentation } from "./AuthScreen.types";

export const AUTH_SCREEN_PRESENTATION = {
  phone: {
    icon: Phone,
    title: "Введите номер телефона",
    description: () =>
      "Подтвердите номер, чтобы оформить заказ и посмотреть историю заказов.",
  },
  otp: {
    icon: Phone,
    title: "Введите код",
    description: (state) =>
      `Отправили код на ${state.phone}. Введите его для подтверждения.`,
  },
  register: {
    icon: UserRound,
    title: "Как к вам обращаться?",
    description: () => "Имя нужно для заказов и истории.",
  },
} satisfies AuthScreenPresentation;
