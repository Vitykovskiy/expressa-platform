import { request } from "node:https";
import type { LookupFunction } from "node:net";
import webpush, { type RequestDetails } from "web-push";
import type {
  PushDeliveryResult,
  PushNotification,
  PushSender,
  PushSubscription,
} from "../application/push-notifications.types";
import type { WebPushSenderDependencies } from "./web-push.sender.types";
import { resolvePushDestination } from "./web-push-destination";
import { pushDeliveryTimeoutMs } from "./web-push.sender.constants";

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
  ): Promise<PushDeliveryResult> {
    const signal = AbortSignal.timeout(pushDeliveryTimeoutMs);
    let status: number | undefined;

    try {
      const endpoint = new URL(subscription.endpoint);
      const details = webpush.generateRequestDetails(
        {
          endpoint: endpoint.href,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify(notification),
        notification.expiresAt === undefined
          ? {}
          : {
              TTL: Math.max(
                0,
                Math.floor((notification.expiresAt - Date.now()) / 1000),
              ),
            },
      );
      const lookup = await resolvePushDestination(endpoint, signal);

      status = await sendPushRequest(endpoint, details, lookup, signal);
    } catch {
      throw new Error("Push delivery did not complete");
    }

    if (status === 404 || status === 410) {
      return "subscription-gone";
    }

    if (status !== undefined && status >= 200 && status < 300) {
      return "sent";
    }

    if (
      status !== undefined &&
      status < 500 &&
      status !== 408 &&
      status !== 429
    ) {
      return "rejected";
    }

    throw new Error("Push service rejected delivery");
  }
}

function sendPushRequest(
  endpoint: URL,
  details: RequestDetails,
  lookup: LookupFunction | undefined,
  signal: AbortSignal,
): Promise<number | undefined> {
  signal.throwIfAborted();

  return new Promise((resolve, reject) => {
    const incomplete = () => reject(new Error("Incomplete push response"));
    const options = {
      agent: false as const,
      autoSelectFamily: true,
      lookup,
      rejectUnauthorized: true,
      method: details.method,
      headers: details.headers,
    };
    const outgoing = request(endpoint, options, (response) => {
      response.once("error", () => {
        outgoing.destroy();
        incomplete();
      });
      response.once("end", () => {
        if (response.complete && !signal.aborted) {
          resolve(response.statusCode);
        } else {
          incomplete();
        }
      });
      response.resume();
    });

    // Держим срок до закрытия соединения, даже если отправка тела уже закончилась.
    const abort = () => outgoing.destroy(new Error("Push delivery timed out"));

    signal.addEventListener("abort", abort, { once: true });
    outgoing.once("error", incomplete);
    outgoing.once("close", () => {
      signal.removeEventListener("abort", abort);
      incomplete();
    });
    outgoing.end(details.body ?? undefined);
  });
}
