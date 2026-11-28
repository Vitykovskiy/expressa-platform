export type UiNotificationVariant = "warning" | "error" | "success";

export interface UiNotificationProps {
  message: string | null;
  role?: "status" | "alert";
  variant?: UiNotificationVariant;
  persistent?: boolean;
}

export type UiNotificationEmits = {
  close: [];
};

export interface CustomerNotification {
  id: number;
  message: string;
  variant: UiNotificationVariant;
}

export interface CustomerNotifications {
  notify(message: string, variant?: UiNotificationVariant): void;
}
