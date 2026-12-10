import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { leases } from "@/db/schema/leases";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { payments } from "@/db/schema/payments";
import { utilityBills } from "@/db/schema/utilities";
import { maintenanceTickets } from "@/db/schema/maintenance_tickets";
import { eq, and, desc } from "drizzle-orm";
import { currentUser } from "@clerk/nextjs/server";

import MpesaPaymentButton from "@/components/MpesaPaymentButton";
import MoveOutButton from "@/components/MoveOutButton";
import EarlyTerminationResponse from "@/components/EarlyTerminationResponse";
import MaintenanceRequestForm from "@/components/MaintenanceRequestForm";
import ActionMenu from "@/components/ActionMenu";
import TenantLeaseWorkspace, {
  LeaseWorkspaceTab,
} from "@/components/TenantLeaseWorkspace";

function formatBillingMonthLabel(ym: string) {
  const [y, m] = ym.split("-");
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  if (isNaN(dt.getTime())) return ym;
  return dt.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function TenantLeasePage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { tab?: string };
}) {
  const clerkUser = await currentUser();
  if (!clerkUser) return notFound();

  const [lease] = await db
    .select({
      id: leases.id,
      tenantId: leases.tenantId,
      status: leases.status,
      startDate: leases.startDate,
      endDate: leases.endDate,
      leaseDuration: leases.leaseDuration,
      rentAmount: leases.rentAmount,
      propertyId: properties.id,
      propertyTitle: properties.title,
      propertyLocation: properties.location,
      buildingName: properties.buildingName,
      unitNumber: properties.unitNumber,
    })
    .from(leases)
    .innerJoin(properties, eq(leases.propertyId, properties.id))
    .where(eq(leases.id, params.id));

  if (!lease) return notFound();

  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id));
  if (!dbUser || dbUser.id !== lease.tenantId) {
    return (
      <div className="p-10 text-center font-bold text-rose-600">
        Unauthorized access. This area is for the registered resident only.
      </div>
    );
  }

  const [leasePayments, leaseUtilities, tickets] = await Promise.all([
    db
      .select()
      .from(payments)
      .where(eq(payments.leaseId, lease.id))
      .orderBy(desc(payments.paymentDate)),
    db
      .select()
      .from(utilityBills)
      .where(eq(utilityBills.leaseId, lease.id))
      .orderBy(desc(utilityBills.billingMonth)),
    db
      .select()
      .from(maintenanceTickets)
      .where(
        and(
          eq(maintenanceTickets.propertyId, lease.propertyId),
          eq(maintenanceTickets.tenantId, dbUser.id)
        )
      )
      .orderBy(desc(maintenanceTickets.createdAt)),
  ]);

  const today = new Date();
  const currentMonthStr = today.toISOString().slice(0, 7);
  const currentMonthLabel = formatBillingMonthLabel(currentMonthStr);
  const periodStart = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1, 0, 0, 0)
  );
  const periodEnd = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1, 0, 0, 0)
  );

  const currentUtilityBill = leaseUtilities.find(
    (u) => u.billingMonth === currentMonthStr
  );

  const baseRent = lease.rentAmount || 0;
  const currentMonthUtilities = currentUtilityBill?.totalUtilityAmount || 0;
  const currentMonthTotalBilled = baseRent + currentMonthUtilities;

  const currentMonthPaid = leasePayments
    .filter((p) => {
      const d = new Date(p.paymentDate);
      return p.status === "completed" && d >= periodStart && d < periodEnd;
    })
    .reduce((sum, p) => sum + p.amountPaid, 0);

  const currentMonthPending = leasePayments
    .filter((p) => {
      const d = new Date(p.paymentDate);
      return p.status === "pending" && d >= periodStart && d < periodEnd;
    })
    .reduce((sum, p) => sum + p.amountPaid, 0);

  const currentMonthBalanceDue = Math.max(
    0,
    currentMonthTotalBilled - currentMonthPaid
  );

  const amountForPaymentModal =
    currentMonthBalanceDue > 0 ? currentMonthBalanceDue : currentMonthTotalBilled;

  const totalRentPaid = leasePayments
    .filter((p) => p.status === "completed")
    .reduce((sum, p) => sum + p.amountPaid, 0);

  const openTicketsCount = tickets.filter(
    (t) => t.status !== "resolved"
  ).length;

  const startDate = new Date(lease.startDate);
  const endDate = lease.endDate ? new Date(lease.endDate) : null;

  let nextPayment = new Date(
    today.getFullYear(),
    today.getMonth(),
    startDate.getDate()
  );
  if (nextPayment < today) nextPayment.setMonth(nextPayment.getMonth() + 1);

  let daysRemaining: number | null = null;
  let renewalDeadline: Date | null = null;
  let leaseProgress = 0;

  if (endDate) {
    const totalDays = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 3600 * 24)
    );
    daysRemaining = Math.ceil(
      (endDate.getTime() - today.getTime()) / (1000 * 3600 * 24)
    );
    leaseProgress = Math.max(
      0,
      Math.min(100, ((totalDays - daysRemaining) / totalDays) * 100)
    );
    renewalDeadline = new Date(endDate);
    renewalDeadline.setDate(renewalDeadline.getDate() - 60);
  }

  const validTabs: LeaseWorkspaceTab[] = [
    "overview",
    "utilities",
    "maintenance",
    "terms",
  ];
  const initialTab: LeaseWorkspaceTab =
    searchParams?.tab &&
    validTabs.includes(searchParams.tab as LeaseWorkspaceTab)
      ? (searchParams.tab as LeaseWorkspaceTab)
      : "overview";

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      {/* Top Bar: Back link + Unit Title + Top-of-page Primary Action & Menu */}
      <div className="mb-5">
        <Link
          href="/dashboard"
          className="text-xs sm:text-sm text-slate-500 hover:text-blue-600 inline-flex items-center gap-1 mb-2 font-medium"
        >
          &larr; Back to Dashboard
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                {lease.propertyTitle}
              </h1>
              {lease.unitNumber && (
                <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded border border-slate-200">
                  Door {lease.unitNumber}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border bg-emerald-50 text-emerald-700 border-emerald-200">
                {lease.status.replace(/_/g, " ")}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              📍 {lease.propertyLocation}
              {lease.buildingName ? ` • ${lease.buildingName}` : ""}
            </p>
          </div>

          {/* Immediate Top-Level Actions — Zero scrolling required */}
          <div className="flex flex-wrap items-center gap-2">
            <MpesaPaymentButton
              leaseId={lease.id}
              amount={amountForPaymentModal}
              propertyTitle={lease.propertyTitle}
            />

            {lease.status === "active" && (
              <ActionMenu label="More" variant="secondary" align="auto">
                <MoveOutButton leaseId={lease.id} />
              </ActionMenu>
            )}
          </div>
        </div>
      </div>

      {lease.status === "early_termination_offered" && (
        <div className="mb-5">
          <EarlyTerminationResponse leaseId={lease.id} />
        </div>
      )}

      {/* 4-Tab Zero-Scroll Workspace */}
      <TenantLeaseWorkspace
        initialTab={initialTab}
        utilityCount={leaseUtilities.length}
        openTicketsCount={openTicketsCount}
        overviewSection={
          <div className="space-y-5">
            {/* Financial Overview */}
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                  💳 Monthly Summary
                </h3>
                <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full">
                  {currentMonthLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <p className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                    Base Rent
                  </p>
                  <p className="font-black text-lg sm:text-xl text-slate-900 mt-0.5">
                    Ksh {baseRent.toLocaleString()}
                  </p>
                </div>

                <div>
                  <p className="text-cyan-800 text-[11px] font-bold uppercase tracking-wider">
                    Utilities ({currentMonthStr})
                  </p>
                  <p className="font-black text-lg sm:text-xl text-cyan-900 mt-0.5">
                    Ksh {currentMonthUtilities.toLocaleString()}
                  </p>
                  {currentUtilityBill && (
                    <p className="text-[11px] text-cyan-700 mt-0.5">
                      Water {currentUtilityBill.waterCharge.toLocaleString()} +
                      Garbage {currentUtilityBill.garbageCharge.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="col-span-2 sm:col-span-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <p className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                    Balance Due Now
                  </p>
                  {currentMonthBalanceDue > 0 ? (
                    <>
                      <p className="font-black text-xl sm:text-2xl text-rose-700 mt-0.5">
                        Ksh {currentMonthBalanceDue.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Of Ksh {currentMonthTotalBilled.toLocaleString()} billed
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-black text-xl sm:text-2xl text-emerald-600 mt-0.5">
                        Settled
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Ksh {currentMonthTotalBilled.toLocaleString()} covered
                      </p>
                    </>
                  )}
                </div>
              </div>

              {currentMonthPending > 0 && (
                <div className="mt-4 px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                  ⏳ Ksh {currentMonthPending.toLocaleString()} awaiting manager
                  verification.
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs sm:text-sm">
                <div>
                  <span className="text-slate-500 block text-[11px] font-bold uppercase">
                    Next Due Date
                  </span>
                  <span className="font-bold text-slate-800">
                    📅{" "}
                    {nextPayment.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] font-bold uppercase">
                    Verified To Date
                  </span>
                  <span className="font-bold text-emerald-700">
                    Ksh {totalRentPaid.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Payment Receipts & History */}
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base mb-4 border-b border-slate-100 pb-3">
                🧾 Payment Receipts ({leasePayments.length})
              </h3>

              {leasePayments.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {leasePayments.map((payment) => (
                    <div
                      key={payment.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm text-slate-800">
                            Ksh {payment.amountPaid.toLocaleString()}
                          </span>
                          <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                            {payment.referenceNumber ||
                              payment.paymentMethod.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {new Date(payment.paymentDate).toLocaleDateString(
                            "en-GB"
                          )}
                          {payment.notes ? ` • ${payment.notes}` : ""}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                          payment.status === "completed"
                            ? "bg-emerald-100 text-emerald-800"
                            : payment.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {payment.status === "completed"
                          ? "Verified"
                          : payment.status === "pending"
                          ? "Pending"
                          : "Rejected"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-slate-500">
                  No payment receipts recorded yet. Tap{" "}
                  <strong>Log Rent Payment Receipt</strong> above after paying.
                </p>
              )}
            </div>
          </div>
        }
        utilitiesSection={
          <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                💧 Water &amp; Utility Sub-Meter Bills
              </h3>
              {leaseUtilities.length > 0 && (
                <span className="text-xs font-bold bg-cyan-50 text-cyan-800 border border-cyan-200 px-2.5 py-0.5 rounded-full">
                  {leaseUtilities.length}{" "}
                  {leaseUtilities.length === 1 ? "bill" : "bills"}
                </span>
              )}
            </div>

            {leaseUtilities.length > 0 ? (
              <div className="space-y-4">
                {(() => {
                  const latest = leaseUtilities[0];
                  return (
                    <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-200">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-800">
                            Latest •{" "}
                            {formatBillingMonthLabel(latest.billingMonth)}
                          </span>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Meter: <strong>{latest.previousReading}</strong>{" "}
                            &rarr; <strong>{latest.currentReading}</strong> (
                            <span className="font-bold text-cyan-900">
                              {latest.unitsConsumed.toFixed(2)} m³
                            </span>{" "}
                            @ Ksh {latest.ratePerUnit.toLocaleString()}/m³)
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[10px] font-bold uppercase text-cyan-800 block">
                            Total
                          </span>
                          <span className="text-lg font-black text-cyan-950">
                            Ksh {latest.totalUtilityAmount.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-cyan-200/70 text-xs">
                        <div>
                          <span className="text-slate-500 block">Water</span>
                          <span className="font-bold text-slate-800">
                            Ksh {latest.waterCharge.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Garbage</span>
                          <span className="font-bold text-slate-800">
                            Ksh {latest.garbageCharge.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Other</span>
                          <span className="font-bold text-slate-800">
                            Ksh {latest.otherCharges.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase font-bold">
                        <th className="py-2 pr-3">Month</th>
                        <th className="py-2 px-3">Meter</th>
                        <th className="py-2 px-3 text-right">Units</th>
                        <th className="py-2 px-3 text-right">Water</th>
                        <th className="py-2 px-3 text-right">Garbage</th>
                        <th className="py-2 pl-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {leaseUtilities.map((bill) => (
                        <tr key={bill.id}>
                          <td className="py-2.5 pr-3 font-bold text-slate-800 whitespace-nowrap">
                            {formatBillingMonthLabel(bill.billingMonth)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {bill.previousReading}&rarr;{bill.currentReading}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-cyan-800 whitespace-nowrap">
                            {bill.unitsConsumed.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                            {bill.waterCharge.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                            {bill.garbageCharge.toLocaleString()}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-black text-slate-900 whitespace-nowrap">
                            Ksh {bill.totalUtilityAmount.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-500">
                No water sub-meter or garbage statements posted yet.
              </p>
            )}
          </div>
        }
        maintenanceSection={
          <div className="space-y-5">
            <MaintenanceRequestForm propertyId={lease.propertyId} />

            {tickets.length > 0 && (
              <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
                <h3 className="font-bold text-slate-800 text-sm sm:text-base mb-4 border-b border-slate-100 pb-3">
                  📋 Request History ({tickets.length})
                </h3>
                <div className="space-y-3">
                  {tickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="p-3.5 border border-slate-100 rounded-lg bg-slate-50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-sm text-slate-800">
                            {ticket.title}
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            {new Date(ticket.createdAt).toLocaleDateString(
                              "en-GB"
                            )}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                            ticket.status === "resolved"
                              ? "bg-emerald-100 text-emerald-700"
                              : ticket.status === "in_progress"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {ticket.status.replace("_", " ")}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
                        {ticket.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        }
        termsSection={
          <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
            <h3 className="font-bold text-slate-800 text-sm sm:text-base mb-4 border-b border-slate-100 pb-3">
              📜 Contract &amp; Lease Terms
            </h3>

            <div
              className={`mb-5 p-3.5 rounded-lg border ${
                endDate
                  ? "bg-blue-50 border-blue-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <h4
                className={`font-bold text-sm sm:text-base ${
                  endDate ? "text-blue-900" : "text-emerald-900"
                }`}
              >
                {endDate
                  ? "📝 Fixed-Term Lease Agreement"
                  : "🤝 Month-to-Month Agreement"}
              </h4>
              <p
                className={`text-xs sm:text-sm mt-1 ${
                  endDate ? "text-blue-700" : "text-emerald-700"
                }`}
              >
                {endDate
                  ? `Fixed contract ending on ${endDate.toLocaleDateString(
                      "en-GB"
                    )}.`
                  : "Flexible open-ended agreement. Standard 30-day notice applies for vacating."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm">
              <div>
                <p className="text-slate-500 text-[11px] font-bold uppercase">
                  Lease Start
                </p>
                <p className="font-bold text-slate-800 mt-0.5">
                  {startDate.toLocaleDateString("en-GB")}
                </p>
              </div>
              <div>
                <p className="text-slate-500 text-[11px] font-bold uppercase">
                  Duration
                </p>
                <p className="font-bold text-blue-700 bg-blue-50 inline-block px-2 py-0.5 rounded border border-blue-100 mt-0.5">
                  {lease.leaseDuration || "Month-to-Month"}
                </p>
              </div>

              {endDate && (
                <>
                  <div>
                    <p className="text-slate-500 text-[11px] font-bold uppercase">
                      Time Remaining
                    </p>
                    <p
                      className={`font-bold mt-0.5 ${
                        daysRemaining! < 60
                          ? "text-rose-600"
                          : "text-emerald-600"
                      }`}
                    >
                      {daysRemaining! > 0 ? `${daysRemaining} Days` : "Expired"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-[11px] font-bold uppercase">
                      Renewal Window
                    </p>
                    <p className="font-bold text-slate-800 mt-0.5">
                      {renewalDeadline?.toLocaleDateString("en-GB")}
                    </p>
                  </div>
                </>
              )}
            </div>

            {endDate && daysRemaining! > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <div className="flex justify-between text-xs font-bold text-slate-500 mb-1.5">
                  <span>Lease Progress</span>
                  <span>{leaseProgress.toFixed(0)}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all duration-700 ${
                      daysRemaining! < 60 ? "bg-amber-400" : "bg-blue-500"
                    }`}
                    style={{ width: `${leaseProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}