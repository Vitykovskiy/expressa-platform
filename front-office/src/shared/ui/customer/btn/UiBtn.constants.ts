import type { UiBtnProps } from "./UiBtn.types";

export const UI_BTN_DEFAULTS = {
  disabled: false,
  emptyState: false,
  loading: false,
  navigation: false,
  navigationDirection: "back",
  type: "button",
} satisfies Required<
  Pick<
    UiBtnProps,
    | "disabled"
    | "emptyState"
    | "loading"
    | "navigation"
    | "navigationDirection"
    | "type"
  >
>;
