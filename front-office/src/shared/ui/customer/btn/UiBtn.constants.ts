import type { UiBtnProps } from "./UiBtn.types";

export const BUTTON_DEFAULTS = {
  disabled: false,
  loading: false,
  type: "button",
} satisfies Required<Pick<UiBtnProps, "disabled" | "loading" | "type">>;

export const UI_BTN_DEFAULTS = {
  ...BUTTON_DEFAULTS,
  emptyState: false,
  navigation: false,
  navigationDirection: "back",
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
