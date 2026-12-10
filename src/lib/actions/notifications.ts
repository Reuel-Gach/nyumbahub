"use server";

import { db } from "@/db";
import { notifications } from "@/db/schema/notifications";
import { users } from "@/db/schema/users";
import { currentUser } from "@clerk/nextjs/server";
import { and, desc, eq } from "drizzle-orm";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: Date;
}

async function getAuthenticatedDbUserId(): Promise<string | null> {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const [dbUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkId, clerkUser.id))
    .limit(1);

  return dbUser?.id || null;
}

export async function getMyNotifications(limit = 20): Promise<{
  items: NotificationItem[];
  unreadCount: number;
}> {
  try {
    const userId = await getAuthenticatedDbUserId();
    if (!userId) return { items: [], unreadCount: 0 };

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
      .where(eq(notifications.userId, userId))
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
    const userId = await getAuthenticatedDbUserId();
    if (!userId) return;

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, userId)
        )
      );
  } catch (error) {
    console.error("Failed to mark notification as read:", error);
  }
}

export async function markAllNotificationsAsRead() {
  try {
    const userId = await getAuthenticatedDbUserId();
    if (!userId) return;

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(eq(notifications.userId, userId), eq(notifications.isRead, false))
      );
  } catch (error) {
    console.error("Failed to mark all notifications as read:", error);
  }
}

export async function deleteNotification(notificationId: string) {
  try {
    const userId = await getAuthenticatedDbUserId();
    if (!userId) return;

    await db
      .delete(notifications)
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, userId)
        )
      );
  } catch (error) {
    console.error("Failed to delete notification:", error);
  }
}

export async function clearReadNotifications() {
  try {
    const userId = await getAuthenticatedDbUserId();
    if (!userId) return;

    await db
      .delete(notifications)
      .where(
        and(eq(notifications.userId, userId), eq(notifications.isRead, true))
      );
  } catch (error) {
    console.error("Failed to clear read notifications:", error);
  }
}

export async function clearAllNotifications() {
  try {
    const userId = await getAuthenticatedDbUserId();
    if (!userId) return;

    await db.delete(notifications).where(eq(notifications.userId, userId));
  } catch (error) {
    console.error("Failed to clear all notifications:", error);
  }
}