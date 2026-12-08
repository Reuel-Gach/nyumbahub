"use server";

import { db } from "@/db";
import { ownerRemittances } from "@/db/schema/remittances";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { eq, and, desc, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";

// --- 1. AGENT ACTION: Record an Owner Remittance Payout ---
export async function recordOwnerRemittance(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const [agentUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));

    if (!agentUser) throw new Error("Agent profile not found.");

    const landlordId = (formData.get("landlordId") as string || "").trim();
    const rawPropertyId = (formData.get("propertyId") as string || "").trim();
    const propertyId = rawPropertyId ? rawPropertyId : null;
    const amountStr = formData.get("amount") as string;
    const remittanceDateStr = formData.get("remittanceDate") as string;
    const paymentMethod =
      (formData.get("paymentMethod") as "m-pesa" | "bank_transfer" | "cash") || "m-pesa";
    const rawReference = (formData.get("referenceNumber") as string || "")
      .trim()
      .toUpperCase();
    const periodLabel = (formData.get("periodLabel") as string || "").trim();
    const notes = (formData.get("notes") as string || "").trim();

    if (!landlordId) throw new Error("Please select a Property Owner.");

    const amount = parseInt(amountStr, 10);
    if (isNaN(amount) || amount <= 0) {
      throw new Error("Please enter a valid remittance amount greater than 0.");
    }

    // Verify this agent actually manages at least one property for this owner
    const managedOwnerProps = await db
      .select({ id: properties.id })
      .from(properties)
      .where(
        and(
          eq(properties.agentId, agentUser.id),
          eq(properties.landlordId, landlordId)
        )
      );

    if (managedOwnerProps.length === 0) {
      throw new Error("Unauthorized: You do not manage any properties for this owner.");
    }

    if (propertyId && !managedOwnerProps.some((p) => p.id === propertyId)) {
      throw new Error("Selected property does not belong to this owner under your agency.");
    }

    const remittanceDate = remittanceDateStr ? new Date(remittanceDateStr) : new Date();

    await db.insert(ownerRemittances).values({
      agentId: agentUser.id,
      landlordId,
      propertyId,
      amount,
      remittanceDate,
      paymentMethod,
      referenceNumber: rawReference || null,
      periodLabel: periodLabel || null,
      notes: notes || null,
    });

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to record owner remittance:", error);
    if (error?.code === "23505") {
      throw new Error("This M-Pesa / bank transaction code has already been recorded.");
    }
    throw new Error(error.message || "Failed to record owner remittance.");
  }
}

// --- 2. READ ACTION: Get Remittance History (For Managing Agents & Property Owners) ---
export async function getPortfolioRemittances() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));

    if (!dbUser) return [];

    const ownerUser = alias(users, "remittance_owner_user");
    const agentUser = alias(users, "remittance_agent_user");

    const rows = await db
      .select({
        id: ownerRemittances.id,
        agentId: ownerRemittances.agentId,
        landlordId: ownerRemittances.landlordId,
        propertyId: ownerRemittances.propertyId,
        amount: ownerRemittances.amount,
        remittanceDate: ownerRemittances.remittanceDate,
        paymentMethod: ownerRemittances.paymentMethod,
        referenceNumber: ownerRemittances.referenceNumber,
        periodLabel: ownerRemittances.periodLabel,
        notes: ownerRemittances.notes,
        propertyTitle: properties.title,
        ownerName: ownerUser.fullName,
        ownerEmail: ownerUser.email,
        agentName: agentUser.fullName,
        agencyName: agentUser.agencyName,
      })
      .from(ownerRemittances)
      .innerJoin(ownerUser, eq(ownerRemittances.landlordId, ownerUser.id))
      .innerJoin(agentUser, eq(ownerRemittances.agentId, agentUser.id))
      .leftJoin(properties, eq(ownerRemittances.propertyId, properties.id))
      .where(
        or(
          eq(ownerRemittances.agentId, dbUser.id),
          eq(ownerRemittances.landlordId, dbUser.id)
        )
      )
      .orderBy(desc(ownerRemittances.remittanceDate));

    return rows.map((row) => ({
      ...row,
      canDelete: row.agentId === dbUser.id,
    }));
  } catch (error) {
    console.error("Failed to fetch portfolio remittances:", error);
    return [];
  }
}

// --- 3. READ ACTION: Get Distinct Property Owners Managed by Logged-In Agent ---
export async function getManagedOwnersList() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));

    if (!dbUser) return [];

    const rows = await db
      .select({
        propertyId: properties.id,
        propertyTitle: properties.title,
        landlordId: users.id,
        ownerName: users.fullName,
        ownerEmail: users.email,
      })
      .from(properties)
      .innerJoin(users, eq(properties.landlordId, users.id))
      .where(eq(properties.agentId, dbUser.id));

    return rows;
  } catch (error) {
    console.error("Failed to fetch managed owners:", error);
    return [];
  }
}

// --- 4. AGENT ACTION: Delete an Erroneous Remittance Record ---
export async function deleteOwnerRemittance(remittanceId: string) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));

    if (!dbUser) throw new Error("User profile not found.");

    const [existing] = await db
      .select({ agentId: ownerRemittances.agentId })
      .from(ownerRemittances)
      .where(eq(ownerRemittances.id, remittanceId));

    if (!existing) throw new Error("Remittance record not found.");
    if (existing.agentId !== dbUser.id) {
      throw new Error("Unauthorized: Only the managing agent who recorded this payout can delete it.");
    }

    await db.delete(ownerRemittances).where(eq(ownerRemittances.id, remittanceId));

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to delete remittance:", error);
    throw new Error(error.message || "Failed to delete remittance record.");
  }
}