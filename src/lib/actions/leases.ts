"use server";

import { db } from "../../db";
import { leases } from "../../db/schema/leases";
import { properties } from "../../db/schema/properties";
import { users } from "../../db/schema/users";
import { tourRequests } from "../../db/schema/tours";
import { eq, and, or, ilike, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";
import { findOrCreateShadowUser, syncAndClaimClerkUser } from "./shadow-users";
import { autoVerifyPropertyByActivity } from "../auto-verify";

function computeLeaseEndDate(startDate: Date, duration: string): Date | null {
  const end = new Date(startDate);
  if (duration === "6 Months") {
    end.setMonth(end.getMonth() + 6);
    return end;
  }
  if (duration === "1 Year") {
    end.setFullYear(end.getFullYear() + 1);
    return end;
  }
  if (duration === "2 Years") {
    end.setFullYear(end.getFullYear() + 2);
    return end;
  }
  return null; // Month-to-Month open-ended lease
}

// --- 1. WRITE ACTION: Finalize Lease from Tour Request ---
export async function moveTenantIn(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const manager = await syncAndClaimClerkUser(clerkUser);
    if (!manager) throw new Error("User profile not found");

    const tourId = formData.get("tourId") as string;
    const propertyId = formData.get("propertyId") as string;
    const tenantName = ((formData.get("tenantName") as string) || "").trim();
    const tenantEmail = ((formData.get("tenantEmail") as string) || "").trim().toLowerCase();

    const rentAmountStr = formData.get("rentAmount") as string;
    const leaseDuration = formData.get("leaseDuration") as string;
    const startDateString = formData.get("startDate") as string;
    const endDateString = formData.get("endDate") as string;

    if (!tourId || tourId.trim() === "") throw new Error("Missing Tour ID");
    if (!propertyId || propertyId.trim() === "") throw new Error("Missing Property ID");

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

    const isAuthorizedManager =
      propertyRecord.agentId === manager.id ||
      (!propertyRecord.agentId && propertyRecord.landlordId === manager.id);

    if (!isAuthorizedManager) {
      throw new Error("Unauthorized: Only the active property manager can finalize a lease.");
    }

    const rentAmount = parseInt(rentAmountStr, 10) || 0;
    const startDate = startDateString ? new Date(startDateString) : new Date();
    const endDate = endDateString ? new Date(endDateString) : null;

    let tenantId: string;
    const foundTenants = tenantEmail
      ? await db.select().from(users).where(ilike(users.email, tenantEmail))
      : [];

    if (foundTenants.length > 0) {
      tenantId = foundTenants[0].id;
    } else {
      const insertedTenant = await db
        .insert(users)
        .values({
          clerkId: null,
          email: tenantEmail || `pending_${crypto.randomUUID()}@nyumbahub.local`,
          fullName: tenantName || "Unknown Tenant",
          role: "tenant",
        })
        .returning();
      tenantId = insertedTenant[0].id;
    }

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

    await db
      .update(properties)
      .set({ isAvailable: false })
      .where(eq(properties.id, propertyId));

    await db
      .update(tourRequests)
      .set({ status: "completed" })
      .where(eq(tourRequests.id, tourId));

    await autoVerifyPropertyByActivity(propertyId);

    revalidatePath("/mgmt/dashboard");
    revalidatePath("/mgmt/tours");
    revalidatePath("/mgmt/finances");
    revalidatePath("/tenant/dashboard");
    revalidatePath("/admin");
    revalidatePath("/");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to move tenant in:", error);
    throw new Error(error.message || "Failed to finalize lease.");
  }
}

// --- 2. WRITE ACTION: Direct Tenant Assignment (Existing or Walk-In Tenants) ---
export async function assignTenantToUnit(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized: Please sign in first.");

    const manager = await syncAndClaimClerkUser(clerkUser);

    const propertyId = ((formData.get("propertyId") as string) || "").trim();
    const tenantName = ((formData.get("tenantName") as string) || "").trim();
    const tenantPhone = ((formData.get("tenantPhone") as string) || "").trim();
    const tenantEmail = ((formData.get("tenantEmail") as string) || "").trim().toLowerCase();
    const rentAmountStr = (formData.get("rentAmount") as string) || "";
    const startDateStr = (formData.get("startDate") as string) || "";
    const leaseDuration = ((formData.get("leaseDuration") as string) || "Month-to-Month").trim();

    if (!propertyId) throw new Error("Please select a property or door.");
    if (!tenantName) throw new Error("Tenant's full name is required.");
    if (!tenantPhone && !tenantEmail) {
      throw new Error("Enter at least the tenant's M-Pesa phone number or email address.");
    }

    const rentAmount = parseInt(rentAmountStr, 10);
    if (isNaN(rentAmount) || rentAmount <= 0) {
      throw new Error("Please enter a valid monthly rent amount greater than 0.");
    }

    // 1. Verify property ownership / agency authority
    const [propertyRecord] = await db
      .select({
        id: properties.id,
        landlordId: properties.landlordId,
        agentId: properties.agentId,
        agencyFeePercent: properties.agencyFeePercent,
      })
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);

    if (!propertyRecord) {
      throw new Error("Selected unit was not found.");
    }

    const isAuthorizedManager =
      propertyRecord.agentId === manager.id ||
      (!propertyRecord.agentId && propertyRecord.landlordId === manager.id);

    if (!isAuthorizedManager) {
      throw new Error("Unauthorized: You are not the active manager for this unit.");
    }

    // 2. Prevent double-assigning a unit that already has an active lease
    const existingActiveLease = await db
      .select({ id: leases.id })
      .from(leases)
      .where(
        and(
          eq(leases.propertyId, propertyId),
          inArray(leases.status, ["active", "move_out_pending", "eviction_notice"])
        )
      )
      .limit(1);

    if (existingActiveLease.length > 0) {
      throw new Error("This unit already has an active tenant lease.");
    }

    // 3. Create or match Shadow Tenant profile by phone or email
    const { user: tenantRecord } = await findOrCreateShadowUser({
      fullName: tenantName,
      email: tenantEmail || null,
      phoneNumber: tenantPhone || null,
      targetRole: "tenant",
    });

    if (tenantRecord.id === manager.id) {
      throw new Error("You cannot assign yourself as the tenant of your own managed unit.");
    }

    // 4. Create active lease & mark unit occupied
    const startDate = startDateStr ? new Date(startDateStr) : new Date();
    const endDate = computeLeaseEndDate(startDate, leaseDuration);

    await db.insert(leases).values({
      propertyId,
      tenantId: tenantRecord.id,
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

    await db
      .update(properties)
      .set({ isAvailable: false })
      .where(eq(properties.id, propertyId));

    await autoVerifyPropertyByActivity(propertyId);

    revalidatePath("/mgmt/dashboard");
    revalidatePath("/mgmt/finances");
    revalidatePath("/dashboard");
    revalidatePath("/admin");
    revalidatePath("/");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to assign tenant to unit:", error);
    throw new Error(error.message || "Failed to assign tenant to unit.");
  }
}

// --- 3. READ ACTION: Get Active Leases for Payments & Ledger ---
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