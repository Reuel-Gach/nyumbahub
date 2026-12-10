import { db } from "@/db";
import { notifications } from "@/db/schema/notifications";
import { pushSubscriptions } from "@/db/schema/push_subscriptions";
import { inArray } from "drizzle-orm";

export type NotificationType =
  | "tour_request"
  | "tour_status"
  | "tour_message"
  | "utility_bill"
  | "payment_submitted"
  | "payment_verified"
  | "maintenance_new"
  | "maintenance_status"
  | "general";

export interface CreateNotificationInput {
  userId: string | null | undefined;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
}

interface WebPushClient {
  setVapidDetails: (
    subject: string,
    publicKey: string,
    privateKey: string
  ) => void;
  sendNotification: (
    subscription: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    },
    payload?: string | Buffer | null
  ) => Promise<unknown>;
}

function cleanEnv(val?: string) {
  return (val || "").trim().replace(/^["']|["']$/g, "");
}

async function getConfiguredWebPush(): Promise<WebPushClient | null> {
  const publicKey = cleanEnv(
    process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  );
  const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  const subject =
    cleanEnv(process.env.VAPID_SUBJECT) || "mailto:support@nyumbahub.co.ke";

  if (!publicKey || !privateKey) {
    console.warn(
      "Web Push skipped: VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY is missing."
    );
    return null;
  }

  try {
    const mod = await import("web-push");
    const candidate = (
      (mod as unknown as { default?: WebPushClient }).default || mod
    ) as WebPushClient;

    if (!candidate || typeof candidate.setVapidDetails !== "function") {
      console.error("web-push module loaded without setVapidDetails");
      return null;
    }

    candidate.setVapidDetails(subject, publicKey, privateKey);
    return candidate;
  } catch (error) {
    console.error("Failed to initialize web-push:", error);
    return null;
  }
}

async function dispatchWebPushForItems(
  items: (CreateNotificationInput & { userId: string })[]
) {
  if (items.length === 0) return;

  const webpush = await getConfiguredWebPush();
  if (!webpush) return;

  try {
    const userIds = Array.from(new Set(items.map((i) => i.userId)));
    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(inArray(pushSubscriptions.userId, userIds));

    if (subs.length === 0) return;

    const subsByUser = new Map<string, (typeof subs)[number][]>();
    for (const sub of subs) {
      const list = subsByUser.get(sub.userId) || [];
      list.push(sub);
      subsByUser.set(sub.userId, list);
    }

    const expiredEndpoints: string[] = [];
    const sendTasks: Promise<void>[] = [];

    for (const item of items) {
      const userSubs = subsByUser.get(item.userId) || [];
      if (userSubs.length === 0) continue;

      const payload = JSON.stringify({
        title: item.title,
        body: item.message,
        url: item.link || "/dashboard",
        tag: `nyumbahub-${item.type}`,
      });

      for (const sub of userSubs) {
        sendTasks.push(
          webpush
            .sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.p256dh,
                  auth: sub.auth,
                },
              },
              payload
            )
            .then(() => {})
            .catch((err: unknown) => {
              const statusCode = (err as { statusCode?: number })?.statusCode;
              if (statusCode === 404 || statusCode === 410) {
                expiredEndpoints.push(sub.endpoint);
              } else {
                console.error("Web push send error:", statusCode || err);
              }
            })
        );
      }
    }

    await Promise.allSettled(sendTasks);

    if (expiredEndpoints.length > 0) {
      await db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.endpoint, expiredEndpoints));
    }
  } catch (error) {
    console.error("Failed to dispatch web push notifications:", error);
  }
}

export async function createNotification(input: CreateNotificationInput) {
  if (!input.userId) return;

  try {
    await db.insert(notifications).values({
      userId: input.userId,
      type: input.type,
      title: input.title.slice(0, 255),
      message: input.message,
      link: input.link || null,
    });

    await dispatchWebPushForItems([{ ...input, userId: input.userId }]);
  } catch (error) {
    console.error("Failed to create notification:", error);
  }
}

export async function createNotificationsBatch(
  inputs: CreateNotificationInput[]
) {
  const valid = inputs.filter(
    (item): item is CreateNotificationInput & { userId: string } =>
      Boolean(item.userId)
  );
  if (valid.length === 0) return;

  try {
    await db.insert(notifications).values(
      valid.map((item) => ({
        userId: item.userId,
        type: item.type,
        title: item.title.slice(0, 255),
        message: item.message,
        link: item.link || null,
      }))
    );

    await dispatchWebPushForItems(valid);
  } catch (error) {
    console.error("Failed to create batch notifications:", error);
  }
}