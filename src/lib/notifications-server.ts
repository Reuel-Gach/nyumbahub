import { db } from "@/db";
import { notifications } from "@/db/schema/notifications";
import { pushSubscriptions } from "@/db/schema/push_subscriptions";
import { and, eq, inArray, lt, or } from "drizzle-orm";
import { getConfiguredWebPush } from "./web-push-client";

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

async function pruneOldNotifications(userIds: string[]) {
  if (userIds.length === 0) return;

  try {
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await db
      .delete(notifications)
      .where(
        and(
          inArray(notifications.userId, userIds),
          or(
            and(
              eq(notifications.isRead, true),
              lt(notifications.createdAt, fourteenDaysAgo)
            ),
            lt(notifications.createdAt, thirtyDaysAgo)
          )
        )
      );
  } catch (error) {
    console.error("Failed to prune old notifications:", error);
  }
}

async function dispatchWebPushForItems(
  items: (CreateNotificationInput & { userId: string })[]
) {
  if (items.length === 0) return;

  const { client: webpush, error } = getConfiguredWebPush();
  if (!webpush) {
    if (error) console.warn("Web Push skipped:", error);
    return;
  }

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

    await Promise.all([
      dispatchWebPushForItems([{ ...input, userId: input.userId }]),
      pruneOldNotifications([input.userId]),
    ]);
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

    const uniqueUserIds = Array.from(new Set(valid.map((v) => v.userId)));
    await Promise.all([
      dispatchWebPushForItems(valid),
      pruneOldNotifications(uniqueUserIds),
    ]);
  } catch (error) {
    console.error("Failed to create batch notifications:", error);
  }
}