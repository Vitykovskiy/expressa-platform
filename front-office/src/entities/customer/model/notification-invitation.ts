import { notificationInvitationStoragePrefix } from "./notification-invitation.constants";
import type { NotificationInvitationStorage } from "./notification-invitation.types";

export function hasNotificationInvitationChoice(
  accountId: string,
  storage?: NotificationInvitationStorage,
): boolean {
  try {
    return (storage ?? window.localStorage).getItem(key(accountId)) === "seen";
  } catch {
    return true;
  }
}

export function rememberNotificationInvitationChoice(
  accountId: string,
  storage?: NotificationInvitationStorage,
): boolean {
  try {
    (storage ?? window.localStorage).setItem(key(accountId), "seen");

    return true;
  } catch {
    return false;
  }
}

function key(accountId: string): string {
  return `${notificationInvitationStoragePrefix}:${accountId}`;
}
