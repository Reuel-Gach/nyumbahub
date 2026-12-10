"use server";

import { db } from "../../db";
import { tourRequests } from "../../db/schema/tours";
import { properties } from "../../db/schema/properties";
import { users } from "../../db/schema/users";
import { revalidatePath } from "next/cache";
import { eq, desc, or, ilike } from "drizzle-orm";
import { currentUser } from "@clerk/nextjs/server";

export async function submitTourRequest(formData: FormData) {
  try {
    const propertyId = formData.get("propertyId") as string;
    const fallbackLandlordId = formData.get("landlordId") as string;
    
    const tenantName = formData.get("tenantName") as string;
    const tenantEmail = (formData.get("tenantEmail") as string || "").trim();
    const tenantPhone = formData.get("tenantPhone") as string;
    const message = formData.get("message") as string;
    const tourDateString = formData.get("tourDate") as string;

    if (!propertyId || !tenantName || !tenantEmail || !tenantPhone || !tourDateString) {
      throw new Error("Missing required fields");
    }

    // Resolve the active property manager (Managing Agent takes precedence over Owner)
    const [propertyRecord] = await db
      .select({
        landlordId: properties.landlordId,
        agentId: properties.agentId,
      })
      .from(properties)
      .where(eq(properties.id, propertyId));

    const assignedManagerId =
      propertyRecord?.agentId || propertyRecord?.landlordId || fallbackLandlordId;

    if (!assignedManagerId) {
      throw new Error("Property manager not found");
    }

    const tourDate = new Date(tourDateString);

    // Identify or create tenant record
    let tenantId: string | null = null;
    const clerkUser = await currentUser();

    if (clerkUser) {
      const [existingUser] = await db
        .select()
        .from(users)
        .where(eq(users.clerkId, clerkUser.id));
      
      if (existingUser) {
        tenantId = existingUser.id;
      }
    }

    if (!tenantId) {
      const [existingByEmail] = await db
        .select()
        .from(users)
        .where(ilike(users.email, tenantEmail));

      if (existingByEmail) {
        tenantId = existingByEmail.id;
      } else {
        const [newUser] = await db.insert(users).values({
          clerkId: clerkUser ? clerkUser.id : `pending_${Date.now()}`,
          email: tenantEmail.toLowerCase(),
          fullName: tenantName,
          role: "tenant",
        }).returning();
        
        tenantId = newUser.id;
      }
    }

    await db.insert(tourRequests).values({
      propertyId,
      landlordId: assignedManagerId,
      tenantId, 
      tenantName,
      tenantEmail,
      tenantPhone,
      message,
      tourDate,
      status: "pending", 
    });

    revalidatePath("/mgmt/dashboard");
    revalidatePath("/mgmt/tours");
    revalidatePath("/dashboard");
    revalidatePath("/");
    
    return { success: true };
  } catch (error) {
    console.error("Failed to submit tour request:", error);
    throw new Error("Failed to submit request to database.");
  }
}

// --- READ ACTION (For Agent & Landlord Dashboards) ---
export async function getLandlordTours() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const existingUsers = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));

    const currentUserId = existingUsers[0]?.id;
    if (!currentUserId) return [];

    const data = await db
      .select({
        id: tourRequests.id,
        propertyId: tourRequests.propertyId,
        tenantName: tourRequests.tenantName,
        tenantEmail: tourRequests.tenantEmail,
        tenantPhone: tourRequests.tenantPhone,
        tourDate: tourRequests.tourDate,
        message: tourRequests.message,
        status: tourRequests.status,
        propertyTitle: properties.title,
        buildingName: properties.buildingName,
        unitNumber: properties.unitNumber,
        pricePerMonth: properties.pricePerMonth,
        category: properties.category,
        agentId: properties.agentId,
        propertyOwnerId: properties.landlordId,
      })
      .from(tourRequests)
      .leftJoin(properties, eq(tourRequests.propertyId, properties.id))
      .where(
        or(
          eq(tourRequests.landlordId, currentUserId),
          eq(properties.landlordId, currentUserId),
          eq(properties.agentId, currentUserId)
        )
      )
      .orderBy(desc(tourRequests.createdAt));

    return data;
  } catch (error) {
    console.error("Failed to fetch management tours:", error);
    return [];
  }
}

// --- UPDATE ACTION (Approve/Decline) ---
export async function updateTourStatus(tourId: string, newStatus: "approved" | "declined" | "completed") {
  try {
    await db.update(tourRequests)
      .set({ status: newStatus })
      .where(eq(tourRequests.id, tourId));

    revalidatePath("/mgmt/dashboard");
    revalidatePath("/mgmt/tours"); 
    revalidatePath("/dashboard");
  } catch (error) {
    console.error("Failed to update tour status:", error);
    throw new Error("Failed to update status");
  }
}