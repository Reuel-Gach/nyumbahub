import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@clerk/nextjs/server";
import { eq, and, inArray, or, ilike, gte, lt, desc } from "drizzle-orm";

import { db } from "../../../../db";
import { leases } from "../../../../db/schema/leases";
import { properties } from "../../../../db/schema/properties";
import { utilityBills } from "../../../../db/schema/utilities";
import { payments } from "../../../../db/schema/payments";
import { tourRequests } from "../../../../db/schema/tours";
import { syncAndClaimClerkUser } from "../../../../lib/actions/shadow-users";
import { getLandlordProperties } from "../../../../lib/actions/properties";
import TenantDashboardWorkspace, {
  TenantLeaseCardData,
  TenantTourCardData,
} from "../../../../components/TenantDashboardWorkspace";

export const dynamic = "force-dynamic";

interface MonthUtilityBillRow {
  leaseId: string;
  unitsConsumed: number;
  waterCharge: number;
  garbageCharge: number;
  totalUtilityAmount: number;
}

interface MonthPaymentRow {
  leaseId: string;
  amountPaid: number;
  status: string;
}

function getNairobiMonthContext() {
  const now = new Date();
  const nairobiParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);

  const year = Number(
    nairobiParts.find((p) => p.type === "year")?.value || now.getFullYear()
  );
  const month = Number(
    nairobiParts.find((p) => p.type === "month")?.value || now.getMonth() + 1
  );

  const currentMonthStr = `${year}-${String(month).padStart(2, "0")}`;
  const currentMonthLabel = new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    month: "long",
    year: "numeric",
  }).format(now);

  // Nairobi is UTC+3 year-round
  const monthStart = new Date(Date.UTC(year, month - 1, 1, -3, 0, 0));
  const nextMonthStart = new Date(Date.UTC(year, month, 1, -3, 0, 0));

  return { currentMonthStr, currentMonthLabel, monthStart, nextMonthStart };
}

export default async function TenantDashboardPage() {
  const clerkUser = await currentUser();
  if (!clerkUser) {
    redirect("/sign-in");
  }

  const dbUser = await syncAndClaimClerkUser(clerkUser);
  const userEmail = (
    dbUser.email ||
    clerkUser.emailAddresses[0]?.emailAddress ||
    ""
  ).trim();

  const { currentMonthStr, currentMonthLabel, monthStart, nextMonthStart } =
    getNairobiMonthContext();

  // Check if this account also owns/manages properties (for quick console switch)
  const managedProps = await getLandlordProperties();
  const hasManagementAccess =
    dbUser.role === "landlord" ||
    dbUser.role === "agent" ||
    managedProps.length > 0;

  // 1. Fetch Tenant's Active & Transitioning Leases
  const rawLeases = await db
    .select({
      id: leases.id,
      status: leases.status,
      rentAmount: leases.rentAmount,
      terminationReason: leases.terminationReason,
      moveOutDate: leases.moveOutDate,
      propertyTitle: properties.title,
      propertyLocation: properties.location,
      buildingName: properties.buildingName,
      unitNumber: properties.unitNumber,
    })
    .from(leases)
    .innerJoin(properties, eq(leases.propertyId, properties.id))
    .where(
      and(
        eq(leases.tenantId, dbUser.id),
        inArray(leases.status, [
          "active",
          "pending",
          "move_out_pending",
          "eviction_notice",
          "early_termination_offered",
        ])
      )
    )
    .orderBy(desc(leases.createdAt));

  const leaseIds = rawLeases.map((l) => l.id);

  // 2. Fetch Current Month Utility Bills & Payments across active leases
  let monthBills: MonthUtilityBillRow[] = [];
  let monthPayments: MonthPaymentRow[] = [];

  if (leaseIds.length > 0) {
    [monthBills, monthPayments] = await Promise.all([
      db
        .select({
          leaseId: utilityBills.leaseId,
          unitsConsumed: utilityBills.unitsConsumed,
          waterCharge: utilityBills.waterCharge,
          garbageCharge: utilityBills.garbageCharge,
          totalUtilityAmount: utilityBills.totalUtilityAmount,
        })
        .from(utilityBills)
        .where(
          and(
            inArray(utilityBills.leaseId, leaseIds),
            eq(utilityBills.billingMonth, currentMonthStr)
          )
        ),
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
            gte(payments.paymentDate, monthStart),
            lt(payments.paymentDate, nextMonthStart)
          )
        ),
    ]);
  }

  const billByLeaseId = new Map<string, MonthUtilityBillRow>(
    monthBills.map((b) => [b.leaseId, b])
  );

  const leaseCards: TenantLeaseCardData[] = rawLeases.map((lease) => {
    const bill = billByLeaseId.get(lease.id);
    const leasePayments = monthPayments.filter((p) => p.leaseId === lease.id);

    const verifiedPaid = leasePayments
      .filter((p) => p.status === "completed")
      .reduce((sum, p) => sum + p.amountPaid, 0);

    const pendingReview = leasePayments
      .filter((p) => p.status === "pending")
      .reduce((sum, p) => sum + p.amountPaid, 0);

    const utilityTotal = bill ? bill.totalUtilityAmount : 0;
    const totalDueThisMonth = lease.rentAmount + utilityTotal;
    const balanceDue = Math.max(0, totalDueThisMonth - verifiedPaid);

    return {
      id: lease.id,
      status: lease.status,
      propertyTitle: lease.propertyTitle,
      propertyLocation: lease.propertyLocation,
      buildingName: lease.buildingName,
      unitNumber: lease.unitNumber,
      terminationReason: lease.terminationReason,
      moveOutDate: lease.moveOutDate,
      baseRent: lease.rentAmount,
      utilityTotal,
      unitsConsumed: bill ? bill.unitsConsumed : null,
      waterCharge: bill ? bill.waterCharge : 0,
      garbageCharge: bill ? bill.garbageCharge : 0,
      totalDueThisMonth,
      verifiedPaid,
      pendingReview,
      balanceDue,
    };
  });

  // 3. Fetch Tenant's Tour Requests (matched by user ID or email)
  const tourOwnerFilter = userEmail
    ? or(
        eq(tourRequests.tenantId, dbUser.id),
        ilike(tourRequests.tenantEmail, userEmail)
      )
    : eq(tourRequests.tenantId, dbUser.id);

  const rawTours = await db
    .select({
      id: tourRequests.id,
      tourDate: tourRequests.tourDate,
      status: tourRequests.status,
      message: tourRequests.message,
      propertyId: tourRequests.propertyId,
      propertyTitle: properties.title,
      propertyLocation: properties.location,
      buildingName: properties.buildingName,
      unitNumber: properties.unitNumber,
    })
    .from(tourRequests)
    .innerJoin(properties, eq(tourRequests.propertyId, properties.id))
    .where(tourOwnerFilter)
    .orderBy(desc(tourRequests.createdAt));

  const tourCards: TenantTourCardData[] = rawTours.map((t) => ({
    id: t.id,
    tourDate: t.tourDate,
    status: t.status,
    message: t.message,
    propertyId: t.propertyId,
    propertyTitle: t.buildingName
      ? `${t.buildingName}${t.unitNumber ? ` • Door ${t.unitNumber}` : ""}`
      : t.propertyTitle,
    propertyLocation: t.propertyLocation,
  }));

  const firstName = dbUser.fullName?.trim().split(/\s+/)[0] || "Resident";

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-5 gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
            Welcome, {firstName}!
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Rent bills, M-Pesa payments, maintenance &amp; tour chats
          </p>
        </div>

        {hasManagementAccess ? (
          <Link
            href="/mgmt/dashboard"
            className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg font-bold transition-colors shadow-xs text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <span>🏢 Management Console</span>
          </Link>
        ) : (
          <Link
            href="/mgmt/properties/new"
            className="bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-3.5 py-2 rounded-lg font-bold transition-colors text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <span>🏠 Own a property? List it here</span>
          </Link>
        )}
      </div>

      {/* Segmented Tenant Workspace */}
      <TenantDashboardWorkspace
        currentMonthStr={currentMonthStr}
        currentMonthLabel={currentMonthLabel}
        currentUserId={dbUser.id}
        leases={leaseCards}
        tours={tourCards}
      />
    </div>
  );
}