import type { Ref } from "vue";

export type UiNotificationVariant = "warning" | "error" | "success";

export interface UiNotificationProps {
  message: string | null;
  role?: "status" | "alert";
  variant?: UiNotificationVariant;
  persistent?: boolean;
  teleportTarget?: HTMLElement | null;
}

export type UiNotificationEmits = {
  close: [];
  resize: [height: number];
};

export interface CustomerNotification {
  id: number;
  message: string;
  variant: UiNotificationVariant;
}

export interface CustomerNotifications {
  suppressInvitations: Readonly<Ref<boolean>>;
  notify(message: string, variant?: UiNotificationVariant): void;
}
