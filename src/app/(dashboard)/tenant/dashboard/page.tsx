import React from "react";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { tourRequests } from "@/db/schema/tours";
import { properties } from "@/db/schema/properties";
import { leases } from "@/db/schema/leases";
import { utilityBills } from "@/db/schema/utilities";
import { payments } from "@/db/schema/payments";
import { eq, desc, and, or, inArray, gte, lt } from "drizzle-orm";
import ActionMenu from "@/components/ActionMenu";
import TenantDashboardWorkspace, {
  TenantLeaseCardData,
} from "@/components/TenantDashboardWorkspace";

export const dynamic = "force-dynamic";

export default async function TenantDashboardPage() {
  const clerkUser = await currentUser();
  if (!clerkUser) {
    return (
      <div className="p-8 text-center text-slate-500">
        Please log in to view your dashboard.
      </div>
    );
  }

  const primaryEmail = clerkUser.emailAddresses[0]?.emailAddress;

  const searchConditions = [eq(users.clerkId, clerkUser.id)];
  if (primaryEmail) {
    searchConditions.push(eq(users.email, primaryEmail));
  }

  const matchingUsers = await db
    .select()
    .from(users)
    .where(or(...searchConditions));

  const myUserIds = matchingUsers.map((u) => u.id);

  let primaryDbUser;

  if (myUserIds.length === 0) {
    const name =
      `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim() ||
      "Resident";
    const [newUser] = await db
      .insert(users)
      .values({
        clerkId: clerkUser.id,
        email: primaryEmail || "no-email@clerk.com",
        fullName: name,
        role: "tenant",
      })
      .returning();
    primaryDbUser = newUser;
    myUserIds.push(newUser.id);
  } else {
    primaryDbUser = matchingUsers[0];

    const userToFix = matchingUsers.find((u) => u.clerkId !== clerkUser.id);
    if (userToFix) {
      await db
        .update(users)
        .set({ clerkId: clerkUser.id })
        .where(eq(users.id, userToFix.id));
    }
  }

  const now = new Date();
  const currentMonthStr = now.toISOString().slice(0, 7);
  const periodStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0)
  );
  const periodEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0)
  );
  const currentMonthLabel = periodStart.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const [myTours, myLeases] = await Promise.all([
    db
      .select({
        id: tourRequests.id,
        tourDate: tourRequests.tourDate,
        status: tourRequests.status,
        message: tourRequests.message,
        propertyId: properties.id,
        propertyTitle: properties.title,
        propertyLocation: properties.location,
      })
      .from(tourRequests)
      .innerJoin(properties, eq(tourRequests.propertyId, properties.id))
      .where(inArray(tourRequests.tenantId, myUserIds))
      .orderBy(desc(tourRequests.createdAt)),

    db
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
          inArray(leases.tenantId, myUserIds),
          inArray(leases.status, [
            "active",
            "pending",
            "move_out_pending",
            "eviction_notice",
            "early_termination_offered",
          ])
        )
      ),
  ]);

  const leaseIds = myLeases.map((l) => l.id);

  const [currentUtilityBills, currentMonthPayments] =
    leaseIds.length > 0
      ? await Promise.all([
          db
            .select()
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
                gte(payments.paymentDate, periodStart),
                lt(payments.paymentDate, periodEnd),
                inArray(payments.status, ["completed", "pending"])
              )
            ),
        ])
      : [[], []];

  const utilityByLease = new Map<string, (typeof currentUtilityBills)[number]>(
    currentUtilityBills.map((u) => [u.leaseId, u])
  );

  const paidThisMonthByLease = new Map<string, number>();
  const pendingThisMonthByLease = new Map<string, number>();

  for (const p of currentMonthPayments) {
    if (p.status === "completed") {
      paidThisMonthByLease.set(
        p.leaseId,
        (paidThisMonthByLease.get(p.leaseId) || 0) + p.amountPaid
      );
    } else if (p.status === "pending") {
      pendingThisMonthByLease.set(
        p.leaseId,
        (pendingThisMonthByLease.get(p.leaseId) || 0) + p.amountPaid
      );
    }
  }

  const leaseCards: TenantLeaseCardData[] = myLeases.map((lease) => {
    const util = utilityByLease.get(lease.id);
    const baseRent = lease.rentAmount || 0;
    const utilityTotal = util?.totalUtilityAmount || 0;
    const totalDueThisMonth = baseRent + utilityTotal;
    const verifiedPaid = paidThisMonthByLease.get(lease.id) || 0;
    const pendingReview = pendingThisMonthByLease.get(lease.id) || 0;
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
      baseRent,
      utilityTotal,
      unitsConsumed: util ? util.unitsConsumed : null,
      waterCharge: util?.waterCharge || 0,
      garbageCharge: util?.garbageCharge || 0,
      totalDueThisMonth,
      verifiedPaid,
      pendingReview,
      balanceDue,
    };
  });

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      {/* Compact Header with Mobile-Aligned Menu */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
            Hi, {primaryDbUser.fullName?.split(" ")[0] || "Resident"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Rent, water bills &amp; property tours
          </p>
        </div>

        <ActionMenu
          label="Menu"
          variant="secondary"
          align="right"
          items={[
            {
              label: "Browse Available Homes",
              href: "/",
              icon: "🔍",
              description: "Search apartments and houses for rent",
            },
            {
              label: "List a Property",
              href: "/mgmt/properties/new",
              icon: "🏠",
              description: "Switch to landlord or agent tools",
            },
          ]}
        />
      </div>

      <TenantDashboardWorkspace
        currentMonthStr={currentMonthStr}
        currentMonthLabel={currentMonthLabel}
        currentUserId={primaryDbUser.id}
        leases={leaseCards}
        tours={myTours}
      />
    </div>
  );
}