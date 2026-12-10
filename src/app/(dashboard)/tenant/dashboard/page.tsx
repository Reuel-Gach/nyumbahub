import React from "react";
import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { tourRequests } from "@/db/schema/tours";
import { properties } from "@/db/schema/properties";
import { leases } from "@/db/schema/leases";
import { utilityBills } from "@/db/schema/utilities";
import { payments } from "@/db/schema/payments";
import { eq, desc, and, or, inArray, gte, lt } from "drizzle-orm";
import TourChatButton from "@/components/TourChatButton";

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

  // 1. FIND ALL USER RECORDS MATCHING THIS PERSON (By Clerk ID OR Email)
  const searchConditions = [eq(users.clerkId, clerkUser.id)];
  if (primaryEmail) {
    searchConditions.push(eq(users.email, primaryEmail));
  }

  const matchingUsers = await db
    .select()
    .from(users)
    .where(or(...searchConditions));

  // 2. EXTRACT ALL POTENTIAL IDs
  const myUserIds = matchingUsers.map((u) => u.id);

  let primaryDbUser;

  // 3. SELF-HEALING LOGIC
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

  // Current calendar month bounds (UTC) for matching utilityBills & payments
  const now = new Date();
  const currentMonthStr = now.toISOString().slice(0, 7); // e.g. "2026-12"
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

  // 4. FETCH TOURS & ACTIVE LEASES USING ALL IDs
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

  // 5. FETCH CURRENT MONTH UTILITY BILLS & PAYMENTS FOR ALL TENANT LEASES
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

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 mt-4">
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-800">
            Welcome, {primaryDbUser.fullName?.split(" ")[0] || "Resident"}!
          </h1>
          <p className="text-slate-500 mt-1">
            Manage your home, monthly rent &amp; utility bills, and tour requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-4 py-2.5 rounded-lg font-bold text-sm border border-emerald-200 transition-colors shadow-sm flex items-center gap-2"
          >
            🔍 Browse Homes
          </Link>
          <Link
            href="/mgmt/properties/new"
            className="bg-slate-50 hover:bg-slate-100 text-slate-600 px-4 py-2.5 rounded-lg font-bold text-sm border border-slate-200 transition-colors shadow-sm flex items-center gap-2"
          >
            🏠 List a Property
          </Link>
        </div>
      </div>

      {/* ACTIVE LEASES, RENT & MONTHLY UTILITIES */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
        <div className="bg-emerald-50 px-6 py-4 border-b border-emerald-100 flex items-center justify-between">
          <h2 className="text-lg font-bold text-emerald-900">
            🏡 My Home, Rent &amp; Utilities
          </h2>
          <span className="text-xs font-bold bg-white text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-full">
            {currentMonthLabel}
          </span>
        </div>

        {myLeases.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {myLeases.map((lease) => {
              const util = utilityByLease.get(lease.id);
              const baseRent = lease.rentAmount || 0;
              const utilityTotal = util?.totalUtilityAmount || 0;
              const totalDueThisMonth = baseRent + utilityTotal;
              const verifiedPaid = paidThisMonthByLease.get(lease.id) || 0;
              const pendingReview = pendingThisMonthByLease.get(lease.id) || 0;
              const balanceDue = Math.max(0, totalDueThisMonth - verifiedPaid);

              return (
                <div
                  key={lease.id}
                  className="p-6 hover:bg-slate-50/70 transition-colors flex flex-col gap-4"
                >
                  {/* Top Row: Property Details & Lease Status */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="flex-grow">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-800 text-xl">
                          {lease.propertyTitle}
                        </h3>
                        {lease.unitNumber && (
                          <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md border border-slate-200">
                            Door {lease.unitNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-500 mt-1">
                        📍 {lease.propertyLocation}
                        {lease.buildingName ? ` • ${lease.buildingName}` : ""}
                      </p>
                    </div>

                    <div className="w-full sm:w-auto flex flex-col sm:flex-row items-start sm:items-center gap-3">
                      {lease.status === "active" ? (
                        <span className="px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-sm font-bold">
                          Active Tenancy
                        </span>
                      ) : lease.status === "pending" ? (
                        <span className="px-4 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-sm font-bold">
                          Pending Verification
                        </span>
                      ) : lease.status === "early_termination_offered" ? (
                        <span className="px-4 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-sm font-bold">
                          Offer Pending
                        </span>
                      ) : lease.status === "move_out_pending" ? (
                        <span className="px-4 py-2 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-sm font-bold">
                          Move-Out Pending
                        </span>
                      ) : lease.status === "eviction_notice" ? (
                        <span className="px-4 py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-sm font-bold">
                          ⚠️ Notice to Vacate
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Current Month Rent + Utility Bill Summary Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                        Base Monthly Rent
                      </span>
                      <span className="text-base font-black text-slate-900 mt-0.5 block">
                        Ksh {baseRent.toLocaleString()}
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-800 block">
                        Water &amp; Utilities
                      </span>
                      <span className="text-base font-black text-cyan-900 mt-0.5 block">
                        Ksh {utilityTotal.toLocaleString()}
                      </span>
                      {util ? (
                        <span className="text-[11px] text-cyan-700 font-medium block">
                          {util.unitsConsumed.toFixed(1)} m³ water (Ksh{" "}
                          {util.waterCharge.toLocaleString()})
                          {util.garbageCharge > 0
                            ? ` + Ksh ${util.garbageCharge.toLocaleString()} garbage`
                            : ""}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 block">
                          Not posted yet for {currentMonthStr}
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                        Total Bill ({currentMonthLabel})
                      </span>
                      <span className="text-base font-black text-slate-900 mt-0.5 block">
                        Ksh {totalDueThisMonth.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-emerald-700 font-semibold block">
                        Paid: Ksh {verifiedPaid.toLocaleString()}
                        {pendingReview > 0
                          ? ` (+${pendingReview.toLocaleString()} pending)`
                          : ""}
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                        Balance Due
                      </span>
                      {balanceDue > 0 ? (
                        <>
                          <span className="text-base font-black text-rose-700 mt-0.5 block">
                            Ksh {balanceDue.toLocaleString()}
                          </span>
                          <span className="text-[11px] text-rose-600 font-semibold block">
                            {verifiedPaid > 0 ? "Partial balance remaining" : "Unpaid"}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-base font-black text-emerald-700 mt-0.5 block">
                            Ksh 0
                          </span>
                          <span className="text-[11px] text-emerald-600 font-semibold block">
                            Settled for {currentMonthStr}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Legal / Warning Banners */}
                  {lease.status === "eviction_notice" && (
                    <div className="mt-1 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 w-full">
                      <div className="flex items-start gap-3">
                        <span className="text-2xl mt-0.5">⚠️</span>
                        <div>
                          <h4 className="font-bold text-base">
                            Legal Notice to Vacate
                          </h4>
                          <p className="text-sm mt-1">
                            Your landlord has issued a 30-day notice to terminate
                            your tenancy.
                          </p>
                          <div className="mt-3 bg-white/60 p-3 rounded-lg border border-rose-100">
                            <p className="text-sm">
                              <strong>Reason:</strong>{" "}
                              {lease.terminationReason || "No reason provided."}
                            </p>
                            <p className="text-sm mt-1 text-rose-900">
                              <strong>Move-out Deadline:</strong>{" "}
                              {lease.moveOutDate
                                ? new Date(lease.moveOutDate).toLocaleDateString(
                                    "en-GB",
                                    {
                                      weekday: "long",
                                      year: "numeric",
                                      month: "long",
                                      day: "numeric",
                                    }
                                  )
                                : "Pending"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {lease.status === "move_out_pending" && lease.moveOutDate && (
                    <div className="mt-1 p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 w-full">
                      <div className="flex items-center gap-3">
                        <span className="text-xl">📅</span>
                        <div>
                          <h4 className="font-bold text-sm">
                            Move-Out Scheduled
                          </h4>
                          <p className="text-sm mt-0.5">
                            Your tenancy is scheduled to end on{" "}
                            <strong>
                              {new Date(lease.moveOutDate).toLocaleDateString(
                                "en-GB"
                              )}
                            </strong>
                            .
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Action Bar */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
                    <Link
                      href={`/tenant/leases/${lease.id}`}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-sm font-bold shadow-sm transition-colors flex items-center gap-2"
                    >
                      💳{" "}
                      {balanceDue > 0
                        ? `Pay Balance (Ksh ${balanceDue.toLocaleString()})`
                        : "Pay Rent & Utilities"}
                    </Link>
                    <Link
                      href={`/tenant/leases/${lease.id}#utilities`}
                      className="bg-cyan-50 hover:bg-cyan-100 text-cyan-900 px-5 py-2.5 rounded-lg text-sm font-bold border border-cyan-200 shadow-sm transition-colors flex items-center gap-2"
                    >
                      💧 Water &amp; Utility Meter
                    </Link>
                    <Link
                      href={`/tenant/leases/${lease.id}#maintenance`}
                      className="bg-white hover:bg-slate-50 text-slate-700 px-5 py-2.5 rounded-lg text-sm font-bold border border-slate-200 shadow-sm transition-colors flex items-center gap-2"
                    >
                      🔧 Request Maintenance
                    </Link>
                    <Link
                      href={`/tenant/leases/${lease.id}`}
                      className="bg-white hover:bg-slate-50 text-slate-700 px-5 py-2.5 rounded-lg text-sm font-bold border border-slate-200 shadow-sm transition-colors flex items-center gap-2"
                    >
                      📄 View Lease Details
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-8 px-4">
            <p className="text-slate-500 font-medium">
              You do not have any active leases yet.
            </p>
          </div>
        )}
      </div>

      {/* MY TOUR REQUESTS */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
        <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-800">
            📅 My Tour Requests
          </h2>
        </div>

        {myTours.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {myTours.map((tour) => (
              <div
                key={tour.id}
                className="p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:bg-slate-50 transition-colors"
              >
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">
                    {tour.propertyTitle}
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    📍 {tour.propertyLocation}
                  </p>
                  <div className="flex items-center gap-4 mt-3">
                    <p className="text-sm text-slate-600 bg-slate-100 px-3 py-1 rounded-md">
                      Date:{" "}
                      <span className="font-bold">
                        {new Date(tour.tourDate).toLocaleDateString("en-GB")}
                      </span>
                    </p>
                    <TourChatButton
                      tour={tour}
                      currentUserId={primaryDbUser.id}
                    />
                  </div>
                </div>
                <div className="w-full sm:w-auto text-left sm:text-right border-t sm:border-t-0 border-slate-100 pt-3 sm:pt-0">
                  <span
                    className={`inline-block px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wide
                    ${
                      tour.status === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : tour.status === "declined"
                        ? "bg-rose-100 text-rose-800"
                        : tour.status === "completed"
                        ? "bg-slate-200 text-slate-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {tour.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-10 px-4">
            <div className="text-4xl mb-3">🗝️</div>
            <p className="text-slate-500 font-medium mb-4">
              You haven&apos;t requested any property tours yet.
            </p>
            <Link
              href="/"
              className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-lg text-sm font-bold shadow-sm transition-colors"
            >
              Browse Available Properties
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}