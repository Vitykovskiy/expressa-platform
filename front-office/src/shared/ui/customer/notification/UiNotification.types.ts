import type { Ref } from "vue";

export interface UiNotificationProps {
  message: string;
  teleportTarget?: HTMLElement | null;
}

export type UiNotificationEmits = {
  close: [];
  resize: [height: number];
};

export interface CustomerNotification {
  id: number;
  message: string;
}

export interface CustomerNotifications {
  suppressInvitations: Readonly<Ref<boolean>>;
  notifyError(message: string): void;
}
