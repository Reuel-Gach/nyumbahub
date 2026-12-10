"use server";

import { db } from "@/db";
import { notifications } from "@/db/schema/notifications";
import { users } from "@/db/schema/users";
import { currentUser } from "@clerk/nextjs/server";
import { and, desc, eq } from "drizzle-orm";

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

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: Date;
}

export interface CreateNotificationInput {
  userId: string | null | undefined;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
}

// Safe single-notification helper (never throws to avoid blocking primary flows)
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
  } catch (error) {
    console.error("Failed to create notification:", error);
  }
}

// Safe batch helper (e.g., when publishing monthly water bills for an entire building)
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
  } catch (error) {
    console.error("Failed to create batch notifications:", error);
  }
}

export async function getMyNotifications(limit = 25): Promise<{
  items: NotificationItem[];
  unreadCount: number;
}> {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return { items: [], unreadCount: 0 };

    const [dbUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.clerkId, clerkUser.id))
      .limit(1);

    if (!dbUser) return { items: [], unreadCount: 0 };

    const rows = await db
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        message: notifications.message,
        link: notifications.link,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, dbUser.id))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);

    const unreadCount = rows.filter((r) => !r.isRead).length;

    return { items: rows, unreadCount };
  } catch (error) {
    console.error("Failed to fetch notifications:", error);
    return { items: [], unreadCount: 0 };
  }
}

export async function markNotificationAsRead(notificationId: string) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return;

    const [dbUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.clerkId, clerkUser.id))
      .limit(1);

    if (!dbUser) return;

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, dbUser.id)
        )
      );
  } catch (error) {
    console.error("Failed to mark notification as read:", error);
  }
}

export async function markAllNotificationsAsRead() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return;

    const [dbUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.clerkId, clerkUser.id))
      .limit(1);

    if (!dbUser) return;

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.userId, dbUser.id),
          eq(notifications.isRead, false)
        )
      );
  } catch (error) {
    console.error("Failed to mark all notifications as read:", error);
  }
}