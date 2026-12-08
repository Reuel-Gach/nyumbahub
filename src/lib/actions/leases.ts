"use server";

import { db } from "../../db";
import { leases } from "../../db/schema/leases";
import { properties } from "../../db/schema/properties";
import { users } from "../../db/schema/users";
import { tourRequests } from "../../db/schema/tours";
import { eq, and, or, ilike } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";

// --- 1. WRITE ACTION: Finalize Lease (Supports Direct Landlords & Managing Agents) ---
export async function moveTenantIn(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const existingUsers = await db.select().from(users).where(eq(users.clerkId, clerkUser.id));
    const manager = existingUsers[0];
    if (!manager) throw new Error("User profile not found");

    const tourId = formData.get("tourId") as string;
    const propertyId = formData.get("propertyId") as string;
    const tenantName = (formData.get("tenantName") as string || "").trim();
    const tenantEmail = (formData.get("tenantEmail") as string || "").trim().toLowerCase();
    
    const rentAmountStr = formData.get("rentAmount") as string;
    const leaseDuration = formData.get("leaseDuration") as string;
    const startDateString = formData.get("startDate") as string;
    const endDateString = formData.get("endDate") as string;
    
    if (!tourId || tourId.trim() === "") throw new Error("Missing Tour ID");
    if (!propertyId || propertyId.trim() === "") throw new Error("Missing Property ID");

    // Fetch the property to preserve true ownership and snapshot agency commission terms
    const [propertyRecord] = await db
      .select({
        landlordId: properties.landlordId,
        agentId: properties.agentId,
        agencyFeePercent: properties.agencyFeePercent,
      })
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);

    if (!propertyRecord) {
      throw new Error("Property not found.");
    }

    // Authorize only the assigned Managing Agent or direct Property Owner
    const isAuthorizedManager =
      propertyRecord.agentId === manager.id ||
      (!propertyRecord.agentId && propertyRecord.landlordId === manager.id);

    if (!isAuthorizedManager) {
      throw new Error("Unauthorized: Only the active property manager can finalize a lease.");
    }

    const rentAmount = parseInt(rentAmountStr, 10) || 0;
    const startDate = startDateString ? new Date(startDateString) : new Date();
    const endDate = endDateString ? new Date(endDateString) : null;

    // Self-healing tenant lookup (case-insensitive)
    let tenantId: string;
    const foundTenants = tenantEmail
      ? await db.select().from(users).where(ilike(users.email, tenantEmail))
      : [];
    
    if (foundTenants.length > 0) {
      tenantId = foundTenants[0].id;
    } else {
      const insertedTenant = await db.insert(users).values({
        clerkId: `pending_${crypto.randomUUID()}`, 
        email: tenantEmail || `pending_${crypto.randomUUID()}@placeholder.com`,
        fullName: tenantName || "Unknown Tenant",
        role: "tenant",
      }).returning();
      tenantId = insertedTenant[0].id;
    }

    // Insert the Lease preserving beneficial owner + managing agent + commission rate
    await db.insert(leases).values({
      propertyId,
      tenantId,
      landlordId: propertyRecord.landlordId,
      agentId: propertyRecord.agentId,
      agencyFeePercent: propertyRecord.agencyFeePercent,
      rentAmount,
      billingCycle: "monthly",
      leaseDuration,
      startDate,
      endDate,
      status: "active",
    });

    await db.update(properties)
      .set({ isAvailable: false }) 
      .where(eq(properties.id, propertyId));

    await db.update(tourRequests)
      .set({ status: "completed" })
      .where(eq(tourRequests.id, tourId));

    revalidatePath("/mgmt/dashboard");
    revalidatePath("/mgmt/tours");
    revalidatePath("/mgmt/finances");
    revalidatePath("/tenant/dashboard");
    revalidatePath("/");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to move tenant in:", error);
    throw new Error(error.message || "Failed to finalize lease.");
  }
}

// --- 2. READ ACTION: Get Active Leases for Payments & Ledger ---
export async function getActiveLeases() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const existingUsers = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));
      
    const currentUserId = existingUsers[0]?.id;
    if (!currentUserId) return [];

    const activeLeases = await db
      .select({
        id: leases.id,
        rentAmount: leases.rentAmount,
        landlordId: leases.landlordId,
        agentId: leases.agentId,
        agencyFeePercent: leases.agencyFeePercent,
        propertyTitle: properties.title,
        tenantName: users.fullName,
      })
      .from(leases)
      .innerJoin(properties, eq(leases.propertyId, properties.id))
      .innerJoin(users, eq(leases.tenantId, users.id))
      .where(
        and(
          or(
            eq(leases.landlordId, currentUserId),
            eq(leases.agentId, currentUserId)
          ),
          eq(leases.status, "active")
        )
      );

    return activeLeases;
  } catch (error) {
    console.error("Failed to fetch active leases:", error);
    return [];
  }
}