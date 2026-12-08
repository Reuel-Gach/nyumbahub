"use server";

import { db } from "../../db";
import { payments } from "../../db/schema/payments";
import { leases } from "../../db/schema/leases";
import { properties } from "../../db/schema/properties";
import { users } from "../../db/schema/users";
import { eq, desc, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";

// Helper: Verify logged-in user is the active manager (Agent or direct Owner) for a lease
async function assertCanManageLease(leaseId: string, clerkUserId: string) {
  const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUserId));
  if (!dbUser) throw new Error("User profile not found.");

  const [lease] = await db
    .select({
      id: leases.id,
      landlordId: leases.landlordId,
      agentId: leases.agentId,
    })
    .from(leases)
    .where(eq(leases.id, leaseId));

  if (!lease) throw new Error("Lease not found.");

  const isAuthorized =
    lease.agentId === dbUser.id ||
    (!lease.agentId && lease.landlordId === dbUser.id);

  if (!isAuthorized) {
    throw new Error("Unauthorized: Only the active property manager can modify payments for this unit.");
  }

  return dbUser;
}

// --- 1. MANAGER ACTION: Log a verified payment directly ---
export async function logPayment(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const leaseId = formData.get("leaseId") as string;
    const amountPaidStr = formData.get("amountPaid") as string;
    const paymentMethod = formData.get("paymentMethod") as "m-pesa" | "bank_transfer" | "cash";
    const rawReference = (formData.get("referenceNumber") as string || "").trim().toUpperCase();
    const notes = (formData.get("notes") as string || "").trim();

    if (!leaseId) throw new Error("Missing Lease ID. Cannot assign payment.");

    await assertCanManageLease(leaseId, clerkUser.id);

    const amountPaid = parseInt(amountPaidStr, 10);
    if (isNaN(amountPaid) || amountPaid <= 0) {
      throw new Error("Invalid payment amount. Must be greater than 0.");
    }

    await db.insert(payments).values({
      leaseId,
      amountPaid,
      paymentMethod: paymentMethod || "m-pesa",
      referenceNumber: rawReference || null,
      notes: notes || null,
      status: "completed",
    });

    revalidatePath("/mgmt/dashboard");
    revalidatePath("/mgmt/finances");
    revalidatePath(`/tenant/leases/${leaseId}`);

    return { success: true };
  } catch (error: any) {
    console.error("Failed to log payment:", error);
    if (error?.code === "23505") {
      throw new Error("This transaction reference code has already been recorded.");
    }
    throw new Error(error.message || "Failed to save payment to database.");
  }
}

// --- 2. TENANT ACTION: Submit M-Pesa / Bank Receipt for Verification ---
export async function submitTenantPaymentReceipt(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized: Please sign in.");

    const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUser.id));
    if (!dbUser) throw new Error("Tenant profile not found.");

    const leaseId = formData.get("leaseId") as string;
    const amountPaidStr = formData.get("amountPaid") as string;
    const paymentMethod = (formData.get("paymentMethod") as "m-pesa" | "bank_transfer" | "cash") || "m-pesa";
    const rawReference = (formData.get("referenceNumber") as string || "").trim().toUpperCase();
    const notes = (formData.get("notes") as string || "").trim();

    if (!leaseId) throw new Error("Missing Lease ID.");
    if (!rawReference) throw new Error("Please enter your M-Pesa or bank transaction reference code.");

    const [lease] = await db.select().from(leases).where(eq(leases.id, leaseId));
    if (!lease || lease.tenantId !== dbUser.id) {
      throw new Error("Unauthorized: You can only submit receipts for your own lease.");
    }

    const amountPaid = parseInt(amountPaidStr, 10);
    if (isNaN(amountPaid) || amountPaid <= 0) {
      throw new Error("Please enter a valid payment amount.");
    }

    await db.insert(payments).values({
      leaseId,
      amountPaid,
      paymentMethod,
      referenceNumber: rawReference,
      notes: notes || null,
      status: "pending",
    });

    revalidatePath(`/tenant/leases/${leaseId}`);
    revalidatePath("/tenant/dashboard");
    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to submit tenant receipt:", error);
    if (error?.code === "23505") {
      throw new Error("This M-Pesa / transaction code has already been submitted.");
    }
    throw new Error(error.message || "Failed to submit payment receipt.");
  }
}

// --- 3. MANAGER ACTION: Verify or Reject a Pending Tenant Receipt ---
export async function verifyPaymentStatus(paymentId: string, newStatus: "completed" | "failed") {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const [existingPayment] = await db
      .select({ id: payments.id, leaseId: payments.leaseId })
      .from(payments)
      .where(eq(payments.id, paymentId));

    if (!existingPayment) throw new Error("Payment record not found.");

    await assertCanManageLease(existingPayment.leaseId, clerkUser.id);

    await db
      .update(payments)
      .set({
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, paymentId));

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");
    revalidatePath(`/tenant/leases/${existingPayment.leaseId}`);

    return { success: true };
  } catch (error: any) {
    console.error("Failed to verify payment:", error);
    throw new Error(error.message || "Failed to update payment status.");
  }
}

// --- 4. READ ACTION: Get Management Ledger (Supports Direct Owners & Managing Agents) ---
export async function getLandlordLedger() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const existingUsers = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));
      
    const currentUserId = existingUsers[0]?.id;
    if (!currentUserId) return [];

    const ledger = await db
      .select({
        paymentId: payments.id,
        leaseId: leases.id,
        amount: payments.amountPaid,
        date: payments.paymentDate,
        method: payments.paymentMethod,
        reference: payments.referenceNumber,
        status: payments.status,
        notes: payments.notes,
        propertyTitle: properties.title,
        expectedRent: leases.rentAmount,
        tenantName: users.fullName,
        landlordId: leases.landlordId,
        agentId: leases.agentId,
        agencyFeePercent: leases.agencyFeePercent,
      })
      .from(payments)
      .innerJoin(leases, eq(payments.leaseId, leases.id))
      .innerJoin(properties, eq(leases.propertyId, properties.id))
      .innerJoin(users, eq(leases.tenantId, users.id))
      .where(
        or(
          eq(leases.landlordId, currentUserId),
          eq(leases.agentId, currentUserId)
        )
      )
      .orderBy(desc(payments.paymentDate));

    return ledger.map((row) => ({
      ...row,
      isDelegatedToAgent: Boolean(row.agentId && row.agentId !== currentUserId),
    }));
  } catch (error) {
    console.error("Failed to fetch management ledger:", error);
    return [];
  }
}

// --- 5. UPDATE ACTION: Edit an existing payment ---
export async function updatePayment(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const paymentId = formData.get("paymentId") as string;
    const amountPaidStr = formData.get("amountPaid") as string;
    const paymentMethod = formData.get("paymentMethod") as "m-pesa" | "bank_transfer" | "cash";
    const rawReference = (formData.get("referenceNumber") as string || "").trim().toUpperCase();

    if (!paymentId) throw new Error("Missing Payment ID");

    const [existingPayment] = await db
      .select({ leaseId: payments.leaseId })
      .from(payments)
      .where(eq(payments.id, paymentId));

    if (!existingPayment) throw new Error("Payment record not found.");

    await assertCanManageLease(existingPayment.leaseId, clerkUser.id);

    const amountPaid = parseInt(amountPaidStr, 10);
    if (isNaN(amountPaid) || amountPaid <= 0) {
      throw new Error("Invalid payment amount. Must be greater than 0.");
    }

    await db.update(payments).set({
      amountPaid,
      paymentMethod,
      referenceNumber: rawReference || null,
      updatedAt: new Date(),
    }).where(eq(payments.id, paymentId));

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");
    revalidatePath(`/tenant/leases/${existingPayment.leaseId}`);

    return { success: true };
  } catch (error: any) {
    console.error("Failed to update payment:", error);
    if (error?.code === "23505") {
      throw new Error("This transaction reference code is already used by another payment.");
    }
    throw new Error(error.message || "Failed to update payment in database.");
  }
}

// --- 6. DELETE ACTION: Remove a payment ---
export async function deletePayment(paymentId: string) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const [existingPayment] = await db
      .select({ leaseId: payments.leaseId })
      .from(payments)
      .where(eq(payments.id, paymentId));

    if (!existingPayment) throw new Error("Payment record not found.");

    await assertCanManageLease(existingPayment.leaseId, clerkUser.id);

    await db.delete(payments).where(eq(payments.id, paymentId));

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");
    revalidatePath(`/tenant/leases/${existingPayment.leaseId}`);

    return { success: true };
  } catch (error: any) {
    console.error("Failed to delete payment:", error);
    throw new Error(error.message || "Failed to delete payment");
  }
}