import { db } from "@/db";
import { notifications } from "@/db/schema/notifications";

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
