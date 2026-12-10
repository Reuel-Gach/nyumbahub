"use server";

import { db } from "@/db";
import { utilityBills } from "@/db/schema/utilities";
import { leases } from "@/db/schema/leases";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { eq, and, or, inArray, isNull, lt, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";

export interface UtilityMeterRow {
  leaseId: string;
  propertyId: string;
  propertyTitle: string;
  buildingName: string | null;
  unitNumber: string | null;
  tenantName: string;
  billId: string | null;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  ratePerUnit: number;
  waterCharge: number;
  garbageCharge: number;
  otherCharges: number;
  totalUtilityAmount: number;
  notes: string;
  isSavedForMonth: boolean;
}

export interface UtilitySheetData {
  month: string;
  periodLabel: string;
  buildings: string[];
  rows: UtilityMeterRow[];
}

function normalizeBillingMonth(rawMonth?: string) {
  const fallback = new Date().toISOString().slice(0, 7);
  const validMonth =
    rawMonth && /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : fallback;

  const [yearStr, monthStr] = validMonth.split("-");
  const periodStart = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
  const periodEnd = new Date(Date.UTC(Number(yearStr), Number(monthStr), 1));
  const periodLabel = periodStart.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return { validMonth, periodEnd, periodLabel };
}

// --- 1. READ ACTION: Load Sub-Meter Sheet with Auto Carry-Forward ---
export async function getUtilitySheetForMonth(
  rawMonth?: string
): Promise<UtilitySheetData> {
  const { validMonth, periodEnd, periodLabel } = normalizeBillingMonth(rawMonth);

  const empty: UtilitySheetData = {
    month: validMonth,
    periodLabel,
    buildings: [],
    rows: [],
  };

  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return empty;

    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id))
      .limit(1);

    if (!dbUser) return empty;

    // Fetch directly managed active leases (Agent or self-managing Landlord)
    const activeLeases = await db
      .select({
        leaseId: leases.id,
        propertyId: properties.id,
        propertyTitle: properties.title,
        buildingName: properties.buildingName,
        unitNumber: properties.unitNumber,
        tenantName: users.fullName,
      })
      .from(leases)
      .innerJoin(properties, eq(leases.propertyId, properties.id))
      .innerJoin(users, eq(leases.tenantId, users.id))
      .where(
        and(
          or(
            eq(leases.agentId, dbUser.id),
            and(eq(leases.landlordId, dbUser.id), isNull(leases.agentId))
          ),
          inArray(leases.status, ["active", "move_out_pending", "eviction_notice"]),
          lt(leases.startDate, periodEnd)
        )
      );

    if (activeLeases.length === 0) return empty;

    // Sort cleanly by Building Name -> Door Number -> Title
    activeLeases.sort((a, b) => {
      const bA = (a.buildingName || "Standalone Units").toLowerCase();
      const bB = (b.buildingName || "Standalone Units").toLowerCase();
      if (bA !== bB) return bA.localeCompare(bB);

      const uA = a.unitNumber || a.propertyTitle;
      const uB = b.unitNumber || b.propertyTitle;
      return uA.localeCompare(uB, undefined, { numeric: true, sensitivity: "base" });
    });

    const leaseIds = activeLeases.map((l) => l.leaseId);

    // 1. Fetch existing utility bills for the selected month
    const currentMonthBills = await db
      .select()
      .from(utilityBills)
      .where(
        and(
          inArray(utilityBills.leaseId, leaseIds),
          eq(utilityBills.billingMonth, validMonth)
        )
      );

    const currentBillByLease = new Map<string, (typeof currentMonthBills)[number]>(
      currentMonthBills.map((b) => [b.leaseId, b])
    );

    // 2. Fetch latest prior month's bill per lease for automatic previousReading carry-forward
    const priorBills = await db
      .select()
      .from(utilityBills)
      .where(
        and(
          inArray(utilityBills.leaseId, leaseIds),
          lt(utilityBills.billingMonth, validMonth)
        )
      )
      .orderBy(desc(utilityBills.billingMonth));

    const latestPriorByLease = new Map<string, (typeof priorBills)[number]>();
    for (const pb of priorBills) {
      if (!latestPriorByLease.has(pb.leaseId)) {
        latestPriorByLease.set(pb.leaseId, pb);
      }
    }

    const buildingSet = new Set<string>();

    const rows: UtilityMeterRow[] = activeLeases.map((lease) => {
      if (lease.buildingName) {
        buildingSet.add(lease.buildingName);
      }

      const existing = currentBillByLease.get(lease.leaseId);
      const prior = latestPriorByLease.get(lease.leaseId);

      const carriedPrevReading = prior ? prior.currentReading : 0;
      const defaultRate = prior ? prior.ratePerUnit : 150;
      const defaultGarbage = prior ? prior.garbageCharge : 0;

      if (existing) {
        return {
          leaseId: lease.leaseId,
          propertyId: lease.propertyId,
          propertyTitle: lease.propertyTitle,
          buildingName: lease.buildingName,
          unitNumber: lease.unitNumber,
          tenantName: lease.tenantName,
          billId: existing.id,
          previousReading: existing.previousReading,
          currentReading: existing.currentReading,
          unitsConsumed: existing.unitsConsumed,
          ratePerUnit: existing.ratePerUnit,
          waterCharge: existing.waterCharge,
          garbageCharge: existing.garbageCharge,
          otherCharges: existing.otherCharges,
          totalUtilityAmount: existing.totalUtilityAmount,
          notes: existing.notes || "",
          isSavedForMonth: true,
        };
      }

      return {
        leaseId: lease.leaseId,
        propertyId: lease.propertyId,
        propertyTitle: lease.propertyTitle,
        buildingName: lease.buildingName,
        unitNumber: lease.unitNumber,
        tenantName: lease.tenantName,
        billId: null,
        previousReading: carriedPrevReading,
        currentReading: carriedPrevReading,
        unitsConsumed: 0,
        ratePerUnit: defaultRate,
        waterCharge: 0,
        garbageCharge: defaultGarbage,
        otherCharges: 0,
        totalUtilityAmount: defaultGarbage,
        notes: "",
        isSavedForMonth: false,
      };
    });

    return {
      month: validMonth,
      periodLabel,
      buildings: Array.from(buildingSet),
      rows,
    };
  } catch (error) {
    console.error("Failed to fetch utility sheet:", error);
    return empty;
  }
}

// --- 2. WRITE ACTION: Batch Upsert Monthly Sub-Meter Readings ---
export async function saveUtilityReadingsBatch(payload: {
  billingMonth: string;
  entries: {
    leaseId: string;
    previousReading: number;
    currentReading: number;
    ratePerUnit: number;
    garbageCharge: number;
    otherCharges?: number;
    notes?: string;
  }[];
}) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id))
    .limit(1);

  if (!dbUser) throw new Error("User profile not found.");

  const { validMonth } = normalizeBillingMonth(payload.billingMonth);

  if (!payload.entries || payload.entries.length === 0) {
    throw new Error("No meter readings provided.");
  }

  const leaseIds = payload.entries.map((e) => e.leaseId);

  // Verify manager ownership/agency rights on all submitted leases
  const authorizedLeases = await db
    .select({
      id: leases.id,
      propertyId: leases.propertyId,
      landlordId: leases.landlordId,
      agentId: leases.agentId,
    })
    .from(leases)
    .where(
      and(
        inArray(leases.id, leaseIds),
        or(
          eq(leases.agentId, dbUser.id),
          and(eq(leases.landlordId, dbUser.id), isNull(leases.agentId))
        )
      )
    );

  const leaseMap = new Map<string, (typeof authorizedLeases)[number]>(
    authorizedLeases.map((l) => [l.id, l])
  );

  for (const entry of payload.entries) {
    const lease = leaseMap.get(entry.leaseId);
    if (!lease) {
      throw new Error("Unauthorized access to one or more selected leases.");
    }

    const prev = Math.max(0, Number(entry.previousReading) || 0);
    const curr = Math.max(0, Number(entry.currentReading) || 0);

    if (curr < prev) {
      throw new Error(
        `Current reading (${curr}) cannot be lower than previous reading (${prev}).`
      );
    }

    const rate = Math.max(0, Math.round(Number(entry.ratePerUnit) || 0));
    const garbage = Math.max(0, Math.round(Number(entry.garbageCharge) || 0));
    const other = Math.max(0, Math.round(Number(entry.otherCharges) || 0));

    const unitsConsumed = Number((curr - prev).toFixed(2));
    const waterCharge = Math.round(unitsConsumed * rate);
    const totalUtilityAmount = waterCharge + garbage + other;

    await db
      .insert(utilityBills)
      .values({
        leaseId: lease.id,
        propertyId: lease.propertyId,
        landlordId: lease.landlordId,
        agentId: lease.agentId,
        billingMonth: validMonth,
        previousReading: prev,
        currentReading: curr,
        unitsConsumed,
        ratePerUnit: rate,
        waterCharge,
        garbageCharge: garbage,
        otherCharges: other,
        totalUtilityAmount,
        notes: entry.notes?.trim() || null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [utilityBills.leaseId, utilityBills.billingMonth],
        set: {
          previousReading: prev,
          currentReading: curr,
          unitsConsumed,
          ratePerUnit: rate,
          waterCharge,
          garbageCharge: garbage,
          otherCharges: other,
          totalUtilityAmount,
          notes: entry.notes?.trim() || null,
          updatedAt: new Date(),
        },
      });
  }

  revalidatePath("/mgmt/finances");
  revalidatePath("/mgmt/dashboard");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/tenant");

  return { success: true, savedCount: payload.entries.length };
}