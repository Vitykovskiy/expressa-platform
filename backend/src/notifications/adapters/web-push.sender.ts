import webpush from "web-push";
import type {
  PushNotification,
  PushSender,
  PushSubscription,
} from "../application/push-notifications.types";
import type { WebPushSenderDependencies } from "./web-push.sender.types";

export class WebPushSender implements PushSender {
  constructor(dependencies: WebPushSenderDependencies) {
    webpush.setVapidDetails(
      dependencies.subject,
      dependencies.publicKey,
      dependencies.privateKey,
    );
  }

  async send(
    subscription: PushSubscription,
    notification: PushNotification,
  ): Promise<void> {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(notification),
    );
  }
}
