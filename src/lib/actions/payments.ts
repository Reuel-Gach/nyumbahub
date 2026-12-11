"use server";

import { db } from "../../db";
import { payments } from "../../db/schema/payments";
import { leases } from "../../db/schema/leases";
import { properties } from "../../db/schema/properties";
import { users } from "../../db/schema/users";
import { utilityBills } from "../../db/schema/utilities";
import { eq, desc, or, and, inArray, gte, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";
import { createNotification } from "../notifications-server";
import { autoVerifyPropertyByActivity } from "../auto-verify";

export interface MonthlyCollectionRow {
  leaseId: string;
  propertyId: string;
  propertyTitle: string;
  buildingName: string | null;
  unitNumber: string | null;
  tenantId: string;
  tenantName: string;
  tenantPhone: string | null;
  baseRent: number;
  utilityCharge: number;
  waterCharge: number;
  garbageCharge: number;
  expectedRent: number; // Combined Rent + Utilities total billed
  verifiedPaid: number;
  pendingReview: number;
  balanceDue: number;
  overpaidCredit: number;
  collectionStatus: "paid" | "partial" | "unpaid" | "overpaid";
  isDelegatedToAgent: boolean;
  canManage: boolean;
}

export interface MonthlyCollectionSummary {
  month: string;
  periodLabel: string;
  totalBaseRent: number;
  totalUtilities: number;
  totalExpected: number;
  totalCollected: number;
  totalPending: number;
  totalArrears: number;
  collectionRatePercent: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
  rows: MonthlyCollectionRow[];
}

function parseMonthBounds(rawMonth?: string) {
  const fallback = new Date().toISOString().slice(0, 7);
  const validMonth =
    rawMonth && /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : fallback;

  const [yearStr, monthStr] = validMonth.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;

  const periodStart = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
  const periodEnd = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0));
  const periodLabel = periodStart.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return { validMonth, periodStart, periodEnd, periodLabel };
}

async function assertCanManageLease(leaseId: string, clerkUserId: string) {
  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUserId));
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
    throw new Error(
      "Unauthorized: Only the active property manager can modify payments for this unit."
    );
  }

  return dbUser;
}

export async function logPayment(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const leaseId = formData.get("leaseId") as string;
    const amountPaidStr = formData.get("amountPaid") as string;
    const paymentMethod = formData.get("paymentMethod") as
      | "m-pesa"
      | "bank_transfer"
      | "cash";
    const rawReference = ((formData.get("referenceNumber") as string) || "")
      .trim()
      .toUpperCase();
    const notes = ((formData.get("notes") as string) || "").trim();
    const paymentDateStr = (
      (formData.get("paymentDate") as string) || ""
    ).trim();

    if (!leaseId) throw new Error("Missing Lease ID. Cannot assign payment.");

    await assertCanManageLease(leaseId, clerkUser.id);

    const amountPaid = parseInt(amountPaidStr, 10);
    if (isNaN(amountPaid) || amountPaid <= 0) {
      throw new Error("Invalid payment amount. Must be greater than 0.");
    }

    const parsedDate = paymentDateStr ? new Date(paymentDateStr) : new Date();

    await db.insert(payments).values({
      leaseId,
      amountPaid,
      paymentDate: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
      paymentMethod: paymentMethod || "m-pesa",
      referenceNumber: rawReference || null,
      notes: notes || null,
      status: "completed",
    });

    const [leaseInfo] = await db
      .select({
        propertyId: leases.propertyId,
        tenantId: leases.tenantId,
        propertyTitle: properties.title,
        buildingName: properties.buildingName,
        unitNumber: properties.unitNumber,
      })
      .from(leases)
      .innerJoin(properties, eq(leases.propertyId, properties.id))
      .where(eq(leases.id, leaseId))
      .limit(1);

    if (leaseInfo?.propertyId) {
      await autoVerifyPropertyByActivity(leaseInfo.propertyId);
    }

    if (leaseInfo?.tenantId) {
      const unitLabel = leaseInfo.buildingName
        ? `${leaseInfo.buildingName}${
            leaseInfo.unitNumber ? ` (Door ${leaseInfo.unitNumber})` : ""
          }`
        : leaseInfo.propertyTitle;

      await createNotification({
        userId: leaseInfo.tenantId,
        type: "payment_verified",
        title: "Rent Payment Recorded",
        message: `Ksh ${amountPaid.toLocaleString()} (${(
          paymentMethod || "m-pesa"
        ).toUpperCase()}) recorded for ${unitLabel}.`,
        link: `/tenant/leases/${leaseId}`,
      });
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/mgmt/dashboard");
    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/finances/statement");
    revalidatePath(`/tenant/leases/${leaseId}`);
    revalidatePath("/tenant/dashboard");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to log payment:", error);
    if (error?.code === "23505") {
      throw new Error(
        "This transaction reference code has already been recorded."
      );
    }
    throw new Error(error.message || "Failed to save payment to database.");
  }
}

export async function submitTenantPaymentReceipt(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized: Please sign in.");

    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));
    if (!dbUser) throw new Error("Tenant profile not found.");

    const leaseId = formData.get("leaseId") as string;
    const amountPaidStr = formData.get("amountPaid") as string;
    const paymentMethod =
      (formData.get("paymentMethod") as "m-pesa" | "bank_transfer" | "cash") ||
      "m-pesa";
    const rawReference = ((formData.get("referenceNumber") as string) || "")
      .trim()
      .toUpperCase();
    const notes = ((formData.get("notes") as string) || "").trim();

    if (!leaseId) throw new Error("Missing Lease ID.");
    if (!rawReference) {
      throw new Error(
        "Please enter your M-Pesa or bank transaction reference code."
      );
    }

    const [lease] = await db
      .select()
      .from(leases)
      .where(eq(leases.id, leaseId));
    if (!lease || lease.tenantId !== dbUser.id) {
      throw new Error(
        "Unauthorized: You can only submit receipts for your own lease."
      );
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

    const managerId = lease.agentId || lease.landlordId;
    await createNotification({
      userId: managerId,
      type: "payment_submitted",
      title: "New M-Pesa Receipt Submitted",
      message: `${
        dbUser.fullName || "Tenant"
      } submitted Ksh ${amountPaid.toLocaleString()} (Ref: ${rawReference}).`,
      link: "/mgmt/finances",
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

export async function verifyPaymentStatus(
  paymentId: string,
  newStatus: "completed" | "failed"
) {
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

    const [leaseInfo] = await db
      .select({
        propertyId: leases.propertyId,
        tenantId: leases.tenantId,
        amountPaid: payments.amountPaid,
        referenceNumber: payments.referenceNumber,
      })
      .from(payments)
      .innerJoin(leases, eq(payments.leaseId, leases.id))
      .where(eq(payments.id, paymentId))
      .limit(1);

    if (newStatus === "completed" && leaseInfo?.propertyId) {
      await autoVerifyPropertyByActivity(leaseInfo.propertyId);
    }

    if (leaseInfo?.tenantId) {
      await createNotification({
        userId: leaseInfo.tenantId,
        type: "payment_verified",
        title:
          newStatus === "completed"
            ? "Payment Receipt Verified"
            : "Payment Receipt Rejected",
        message:
          newStatus === "completed"
            ? `Your payment of Ksh ${leaseInfo.amountPaid.toLocaleString()}${
                leaseInfo.referenceNumber
                  ? ` (${leaseInfo.referenceNumber})`
                  : ""
              } has been confirmed.`
            : `Your payment receipt${
                leaseInfo.referenceNumber
                  ? ` (${leaseInfo.referenceNumber})`
                  : ""
              } could not be verified. Please check details.`,
        link: `/tenant/leases/${existingPayment.leaseId}`,
      });
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/finances/statement");
    revalidatePath("/mgmt/dashboard");
    revalidatePath(`/tenant/leases/${existingPayment.leaseId}`);
    revalidatePath("/tenant/dashboard");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to verify payment:", error);
    throw new Error(error.message || "Failed to update payment status.");
  }
}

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

export async function getMonthlyCollectionStatus(
  rawMonth?: string
): Promise<MonthlyCollectionSummary> {
  const { validMonth, periodStart, periodEnd, periodLabel } =
    parseMonthBounds(rawMonth);

  const emptySummary: MonthlyCollectionSummary = {
    month: validMonth,
    periodLabel,
    totalBaseRent: 0,
    totalUtilities: 0,
    totalExpected: 0,
    totalCollected: 0,
    totalPending: 0,
    totalArrears: 0,
    collectionRatePercent: 0,
    paidCount: 0,
    partialCount: 0,
    unpaidCount: 0,
    rows: [],
  };

  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return emptySummary;

    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id))
      .limit(1);

    if (!dbUser) return emptySummary;

    const activeLeaseRows = await db
      .select({
        leaseId: leases.id,
        propertyId: properties.id,
        propertyTitle: properties.title,
        buildingName: properties.buildingName,
        unitNumber: properties.unitNumber,
        tenantId: users.id,
        tenantName: users.fullName,
        tenantPhoneNumber: users.phoneNumber,
        tenantLegacyPhone: users.phone,
        baseRent: leases.rentAmount,
        landlordId: leases.landlordId,
        agentId: leases.agentId,
      })
      .from(leases)
      .innerJoin(properties, eq(leases.propertyId, properties.id))
      .innerJoin(users, eq(leases.tenantId, users.id))
      .where(
        and(
          or(
            eq(leases.landlordId, dbUser.id),
            eq(leases.agentId, dbUser.id)
          ),
          inArray(leases.status, [
            "active",
            "move_out_pending",
            "eviction_notice",
          ]),
          lt(leases.startDate, periodEnd)
        )
      );

    if (activeLeaseRows.length === 0) return emptySummary;

    const leaseIds = activeLeaseRows.map((l) => l.leaseId);

    const [monthPayments, monthUtilities] = await Promise.all([
      db
        .select({
          leaseId: payments.leaseId,
          amountPaid: payments.amountPaid,
          status: payments.status,
        })
        .from(payments)
        .where(
          and(
            inArray(payments.leaseId, leaseIds),
            gte(payments.paymentDate, periodStart),
            lt(payments.paymentDate, periodEnd),
            inArray(payments.status, ["completed", "pending"])
          )
        ),
      db
        .select({
          leaseId: utilityBills.leaseId,
          waterCharge: utilityBills.waterCharge,
          garbageCharge: utilityBills.garbageCharge,
          totalUtilityAmount: utilityBills.totalUtilityAmount,
        })
        .from(utilityBills)
        .where(
          and(
            inArray(utilityBills.leaseId, leaseIds),
            eq(utilityBills.billingMonth, validMonth)
          )
        ),
    ]);

    const paidByLease = new Map<string, number>();
    const pendingByLease = new Map<string, number>();
    const utilityByLease = new Map<string, (typeof monthUtilities)[number]>(
      monthUtilities.map((u) => [u.leaseId, u])
    );

    for (const p of monthPayments) {
      if (p.status === "completed") {
        paidByLease.set(
          p.leaseId,
          (paidByLease.get(p.leaseId) || 0) + p.amountPaid
        );
      } else if (p.status === "pending") {
        pendingByLease.set(
          p.leaseId,
          (pendingByLease.get(p.leaseId) || 0) + p.amountPaid
        );
      }
    }

    let totalBaseRent = 0;
    let totalUtilities = 0;
    let totalExpected = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let totalArrears = 0;
    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;

    const rows: MonthlyCollectionRow[] = activeLeaseRows.map((lease) => {
      const verifiedPaid = paidByLease.get(lease.leaseId) || 0;
      const pendingReview = pendingByLease.get(lease.leaseId) || 0;
      const util = utilityByLease.get(lease.leaseId);

      const baseRent = lease.baseRent || 0;
      const utilityCharge = util?.totalUtilityAmount || 0;
      const waterCharge = util?.waterCharge || 0;
      const garbageCharge = util?.garbageCharge || 0;
      const expected = baseRent + utilityCharge;

      const balanceDue = Math.max(0, expected - verifiedPaid);
      const overpaidCredit = Math.max(0, verifiedPaid - expected);

      let collectionStatus: MonthlyCollectionRow["collectionStatus"] = "unpaid";
      if (verifiedPaid > expected) {
        collectionStatus = "overpaid";
        paidCount += 1;
      } else if (verifiedPaid === expected && expected > 0) {
        collectionStatus = "paid";
        paidCount += 1;
      } else if (verifiedPaid > 0) {
        collectionStatus = "partial";
        partialCount += 1;
      } else {
        collectionStatus = "unpaid";
        unpaidCount += 1;
      }

      totalBaseRent += baseRent;
      totalUtilities += utilityCharge;
      totalExpected += expected;
      totalCollected += verifiedPaid;
      totalPending += pendingReview;
      totalArrears += balanceDue;

      const isDelegatedToAgent = Boolean(
        lease.agentId && lease.agentId !== dbUser.id
      );
      const canManage =
        lease.agentId === dbUser.id ||
        (!lease.agentId && lease.landlordId === dbUser.id);

      return {
        leaseId: lease.leaseId,
        propertyId: lease.propertyId,
        propertyTitle: lease.propertyTitle,
        buildingName: lease.buildingName,
        unitNumber: lease.unitNumber,
        tenantId: lease.tenantId,
        tenantName: isDelegatedToAgent ? "Active Tenant" : lease.tenantName,
        tenantPhone: isDelegatedToAgent
          ? null
          : lease.tenantPhoneNumber || lease.tenantLegacyPhone || null,
        baseRent,
        utilityCharge,
        waterCharge,
        garbageCharge,
        expectedRent: expected,
        verifiedPaid,
        pendingReview,
        balanceDue,
        overpaidCredit,
        collectionStatus,
        isDelegatedToAgent,
        canManage,
      };
    });

    const statusPriority: Record<
      MonthlyCollectionRow["collectionStatus"],
      number
    > = {
      unpaid: 0,
      partial: 1,
      paid: 2,
      overpaid: 3,
    };
    rows.sort(
      (a, b) =>
        statusPriority[a.collectionStatus] - statusPriority[b.collectionStatus]
    );

    const collectionRatePercent =
      totalExpected > 0
        ? Math.min(100, Math.round((totalCollected / totalExpected) * 100))
        : 0;

    return {
      month: validMonth,
      periodLabel,
      totalBaseRent,
      totalUtilities,
      totalExpected,
      totalCollected,
      totalPending,
      totalArrears,
      collectionRatePercent,
      paidCount,
      partialCount,
      unpaidCount,
      rows,
    };
  } catch (error) {
    console.error("Failed to compute monthly collection status:", error);
    return emptySummary;
  }
}

export async function updatePayment(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const paymentId = formData.get("paymentId") as string;
    const amountPaidStr = formData.get("amountPaid") as string;
    const paymentMethod = formData.get("paymentMethod") as
      | "m-pesa"
      | "bank_transfer"
      | "cash";
    const rawReference = ((formData.get("referenceNumber") as string) || "")
      .trim()
      .toUpperCase();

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

    await db
      .update(payments)
      .set({
        amountPaid,
        paymentMethod,
        referenceNumber: rawReference || null,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, paymentId));

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/finances/statement");
    revalidatePath("/mgmt/dashboard");
    revalidatePath(`/tenant/leases/${existingPayment.leaseId}`);

    return { success: true };
  } catch (error: any) {
    console.error("Failed to update payment:", error);
    if (error?.code === "23505") {
      throw new Error(
        "This transaction reference code is already used by another payment."
      );
    }
    throw new Error(error.message || "Failed to update payment in database.");
  }
}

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
    revalidatePath("/mgmt/finances/statement");
    revalidatePath("/mgmt/dashboard");
    revalidatePath(`/tenant/leases/${existingPayment.leaseId}`);
    revalidatePath("/dashboard/tenant");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to delete payment:", error);
    throw new Error(error.message || "Failed to delete payment");
  }
}