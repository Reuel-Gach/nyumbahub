"use server";

import { db } from "../../db";
import { tourMessages } from "../../db/schema/messages";
import { users } from "../../db/schema/users";
import { currentUser } from "@clerk/nextjs/server";
import { eq, asc, and, ne, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

// --- 1. SEND A MESSAGE ---
export async function sendTourMessage(tourId: string, content: string) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const trimmed = content.trim();
  if (!trimmed) throw new Error("Message cannot be empty");

  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id))
    .limit(1);

  if (!dbUser) throw new Error("User not found in database");

  const [inserted] = await db
    .insert(tourMessages)
    .values({
      tourId,
      senderId: dbUser.id,
      content: trimmed,
    })
    .returning();

  revalidatePath("/mgmt/tours");
  revalidatePath("/mgmt/dashboard");
  revalidatePath("/tenant/dashboard");
  revalidatePath("/dashboard");

  return {
    id: inserted.id,
    content: inserted.content,
    createdAt: inserted.createdAt,
    senderId: inserted.senderId,
    senderName: dbUser.fullName,
  };
}

// --- 2. FETCH CHAT HISTORY ---
export async function getTourMessages(tourId: string) {
  try {
    const messages = await db
      .select({
        id: tourMessages.id,
        content: tourMessages.content,
        createdAt: tourMessages.createdAt,
        senderId: tourMessages.senderId,
        senderName: users.fullName,
      })
      .from(tourMessages)
      .innerJoin(users, eq(tourMessages.senderId, users.id))
      .where(eq(tourMessages.tourId, tourId))
      .orderBy(asc(tourMessages.createdAt));

    return messages;
  } catch (error) {
    console.error("Failed to fetch tour messages:", error);
    return [];
  }
}

// --- 3. GET UNREAD MESSAGE COUNT (SINGLE TOUR) ---
export async function getUnreadCountForTour(
  tourId: string,
  currentUserId: string
) {
  try {
    const result = await db
      .select({ count: sql<number>`count(*)` })
      .from(tourMessages)
      .where(
        and(
          eq(tourMessages.tourId, tourId),
          ne(tourMessages.senderId, currentUserId),
          eq(tourMessages.isRead, false)
        )
      );
    return Number(result[0]?.count || 0);
  } catch (error) {
    console.error("Failed to get unread count:", error);
    return 0;
  }
}

// --- 3B. GET UNREAD COUNTS IN BATCH (MULTIPLE TOURS) ---
export async function getUnreadCountsForTours(
  tourIds: string[],
  currentUserId: string
): Promise<Record<string, number>> {
  if (!tourIds.length || !currentUserId) return {};

  try {
    const rows = await db
      .select({
        tourId: tourMessages.tourId,
        count: sql<number>`count(*)`,
      })
      .from(tourMessages)
      .where(
        and(
          inArray(tourMessages.tourId, tourIds),
          ne(tourMessages.senderId, currentUserId),
          eq(tourMessages.isRead, false)
        )
      )
      .groupBy(tourMessages.tourId);

    const map: Record<string, number> = {};
    for (const row of rows) {
      map[row.tourId] = Number(row.count || 0);
    }
    return map;
  } catch (error) {
    console.error("Failed to batch unread counts:", error);
    return {};
  }
}

// --- 4. MARK MESSAGES AS READ ---
export async function markTourMessagesAsRead(tourId: string) {
  const clerkUser = await currentUser();
  if (!clerkUser) return;

  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id))
    .limit(1);

  if (!dbUser) return;

  const updated = await db
    .update(tourMessages)
    .set({ isRead: true })
    .where(
      and(
        eq(tourMessages.tourId, tourId),
        ne(tourMessages.senderId, dbUser.id),
        eq(tourMessages.isRead, false)
      )
    )
    .returning({ id: tourMessages.id });

  if (updated.length > 0) {
    revalidatePath("/mgmt/tours");
    revalidatePath("/mgmt/dashboard");
    revalidatePath("/tenant/dashboard");
    revalidatePath("/dashboard");
  }
}