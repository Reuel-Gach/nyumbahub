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
}: {
  params: { id: string };
}) {
  const clerkUser = await currentUser();
  if (!clerkUser) return notFound();

  // 1. Fetch lease data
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

  // 2. Strict Tenant Authentication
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

  // 3. Fetch Payment History, Utility Bills & Maintenance Tickets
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

  // 4. Ledger, Current-Month Rent + Utilities, & Lease KPI Math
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

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-8">
      <div className="mb-8">
        <Link
          href="/dashboard"
          className="text-sm text-slate-500 hover:text-blue-600 flex items-center gap-1 mb-2 font-medium"
        >
          &larr; Back to Dashboard
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-3xl font-bold text-slate-900">
                {lease.propertyTitle}
              </h1>
              {lease.unitNumber && (
                <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md border border-slate-200">
                  Door {lease.unitNumber}
                </span>
              )}
            </div>
            <p className="text-slate-500 mt-0.5">
              {lease.propertyLocation}
              {lease.buildingName ? ` • ${lease.buildingName}` : ""}
            </p>
          </div>
          <span className="px-4 py-1.5 rounded-full text-sm font-bold tracking-wide uppercase border bg-emerald-50 text-emerald-700 border-emerald-200 w-fit">
            {lease.status.replace(/_/g, " ")}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Financial Overview (Combined Rent + Current Month Utilities) */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-6">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <span className="text-xl">💳</span> Financial Overview
              </h3>
              <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                {currentMonthLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div>
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                  Base Monthly Rent
                </p>
                <p className="font-black text-xl text-slate-900">
                  Ksh {baseRent.toLocaleString()}
                </p>
              </div>

              <div>
                <p className="text-cyan-800 text-xs font-bold uppercase tracking-wider mb-1">
                  Utilities ({currentMonthStr})
                </p>
                <p className="font-black text-xl text-cyan-900">
                  Ksh {currentMonthUtilities.toLocaleString()}
                </p>
                {currentUtilityBill && (
                  <p className="text-[11px] text-cyan-700 mt-0.5">
                    Water {currentUtilityBill.waterCharge.toLocaleString()} + Garbage{" "}
                    {currentUtilityBill.garbageCharge.toLocaleString()}
                  </p>
                )}
              </div>

              <div>
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                  Balance Due Now
                </p>
                {currentMonthBalanceDue > 0 ? (
                  <>
                    <p className="font-black text-2xl text-rose-700">
                      Ksh {currentMonthBalanceDue.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Out of Ksh {currentMonthTotalBilled.toLocaleString()} total
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-black text-2xl text-emerald-600">
                      Settled
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-0.5">
                      Ksh {currentMonthTotalBilled.toLocaleString()} covered
                    </p>
                  </>
                )}
              </div>
            </div>

            {currentMonthPending > 0 && (
              <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                ⏳ You have Ksh {currentMonthPending.toLocaleString()} in submitted
                receipts awaiting manager verification.
              </div>
            )}

            <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                  Next Billing / Due Date
                </p>
                <p className="font-bold text-lg text-slate-800 flex items-center gap-2">
                  📅{" "}
                  {nextPayment.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
              <div>
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                  Total Verified Paid To Date
                </p>
                <p className="font-bold text-lg text-emerald-700">
                  Ksh {totalRentPaid.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {/* Water & Utility Sub-Meter Statements */}
          <div
            id="utilities"
            className="scroll-mt-8 bg-white p-6 rounded-xl border border-slate-200 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-5">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <span className="text-xl">💧</span> Water &amp; Utility Sub-Meter
                Bills
              </h3>
              {leaseUtilities.length > 0 && (
                <span className="text-xs font-bold bg-cyan-50 text-cyan-800 border border-cyan-200 px-2.5 py-0.5 rounded-full">
                  {leaseUtilities.length}{" "}
                  {leaseUtilities.length === 1 ? "statement" : "statements"}
                </span>
              )}
            </div>

            {leaseUtilities.length > 0 ? (
              <div className="space-y-5">
                {/* Latest Statement Highlight Card */}
                {(() => {
                  const latest = leaseUtilities[0];
                  return (
                    <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-200">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-cyan-800">
                            Latest Reading •{" "}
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
                        <div className="text-right">
                          <span className="text-[11px] font-bold uppercase text-cyan-800 block">
                            Utility Total
                          </span>
                          <span className="text-xl font-black text-cyan-950">
                            Ksh {latest.totalUtilityAmount.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-cyan-200/70 text-xs">
                        <div>
                          <span className="text-slate-500 block">Water Charge</span>
                          <span className="font-bold text-slate-800">
                            Ksh {latest.waterCharge.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Garbage Fee</span>
                          <span className="font-bold text-slate-800">
                            Ksh {latest.garbageCharge.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Other Charges</span>
                          <span className="font-bold text-slate-800">
                            Ksh {latest.otherCharges.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {latest.notes && (
                        <p className="text-xs text-slate-600 italic mt-2.5 pt-2 border-t border-cyan-200/50">
                          Note: {latest.notes}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Full Utility Billing History Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase font-bold">
                        <th className="py-2.5 pr-3">Month</th>
                        <th className="py-2.5 px-3">Meter (Prev &rarr; Curr)</th>
                        <th className="py-2.5 px-3 text-right">Units</th>
                        <th className="py-2.5 px-3 text-right">Water</th>
                        <th className="py-2.5 px-3 text-right">Garbage</th>
                        <th className="py-2.5 pl-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {leaseUtilities.map((bill) => (
                        <tr key={bill.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-bold text-slate-800 whitespace-nowrap">
                            {formatBillingMonthLabel(bill.billingMonth)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {bill.previousReading} &rarr; {bill.currentReading}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-cyan-800 whitespace-nowrap">
                            {bill.unitsConsumed.toFixed(2)} m³
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                            Ksh {bill.waterCharge.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                            Ksh {bill.garbageCharge.toLocaleString()}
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
              <p className="text-sm text-slate-500">
                No water sub-meter or garbage statements have been posted for this
                unit yet.
              </p>
            )}
          </div>

          {/* Payment History */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <span className="text-xl">🧾</span> Payment Receipts &amp; History
            </h3>

            {leasePayments.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {leasePayments.map((payment) => (
                  <div
                    key={payment.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">
                          Ksh {payment.amountPaid.toLocaleString()}
                        </span>
                        <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                          {payment.referenceNumber ||
                            payment.paymentMethod.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {new Date(payment.paymentDate).toLocaleDateString("en-GB")}
                        {payment.notes ? ` • ${payment.notes}` : ""}
                      </p>
                    </div>
                    <div>
                      {payment.status === "completed" && (
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                          Verified
                        </span>
                      )}
                      {payment.status === "pending" && (
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                          Pending Verification
                        </span>
                      )}
                      {payment.status === "failed" && (
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                          Rejected
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                No payment receipts recorded yet. Click{" "}
                <strong>Log Rent Payment Receipt</strong> after sending rent &amp;
                utilities.
              </p>
            )}
          </div>

          {/* Contract & Lease Terms */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2 border-b border-slate-100 pb-3">
              <span className="text-xl">📜</span> Contract &amp; Lease Terms
            </h3>

            <div
              className={`mb-6 p-4 rounded-lg border ${
                endDate
                  ? "bg-blue-50 border-blue-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="text-2xl mt-0.5">{endDate ? "📝" : "🤝"}</span>
                <div>
                  <h4
                    className={`font-bold text-lg ${
                      endDate ? "text-blue-900" : "text-emerald-900"
                    }`}
                  >
                    {endDate
                      ? "Fixed-Term Lease Agreement"
                      : "Month-to-Month Agreement"}
                  </h4>
                  <p
                    className={`text-sm mt-1 ${
                      endDate ? "text-blue-700" : "text-emerald-700"
                    }`}
                  >
                    {endDate
                      ? `You are currently on a fixed contract ending on ${endDate.toLocaleDateString(
                          "en-GB"
                        )}.`
                      : "You are on a flexible, open-ended agreement. Standard 30-day notice applies for vacating."}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-y-6 gap-x-4">
              <div>
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                  Lease Start
                </p>
                <p className="font-bold text-slate-800">
                  {startDate.toLocaleDateString("en-GB")}
                </p>
              </div>
              <div>
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                  Duration
                </p>
                <p className="font-bold text-blue-700 bg-blue-50 inline-block px-2 py-0.5 rounded border border-blue-100">
                  {lease.leaseDuration || "Month-to-Month"}
                </p>
              </div>

              {endDate && (
                <>
                  <div>
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                      Time Remaining
                    </p>
                    <p
                      className={`font-bold ${
                        daysRemaining! < 60 ? "text-rose-600" : "text-emerald-600"
                      }`}
                    >
                      {daysRemaining! > 0 ? `${daysRemaining} Days` : "Expired"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">
                      Recommended Renewal
                    </p>
                    <p className="font-bold text-slate-800">
                      {renewalDeadline?.toLocaleDateString("en-GB")}
                    </p>
                  </div>
                </>
              )}
            </div>

            {endDate && daysRemaining! > 0 && (
              <div className="mt-6 pt-6 border-t border-slate-100">
                <div className="flex justify-between text-xs font-bold text-slate-500 mb-2">
                  <span>Lease Progress</span>
                  <span>{leaseProgress.toFixed(0)}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all duration-1000 ${
                      daysRemaining! < 60 ? "bg-amber-400" : "bg-blue-500"
                    }`}
                    style={{ width: `${leaseProgress}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>

          {/* Maintenance Request Section */}
          <div id="maintenance" className="scroll-mt-8 space-y-6">
            <MaintenanceRequestForm propertyId={lease.propertyId} />

            {tickets.length > 0 && (
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2 border-b border-slate-100 pb-3">
                  <span className="text-xl">📋</span> Request History
                </h3>
                <div className="space-y-4">
                  {tickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="p-4 border border-slate-100 rounded-lg bg-slate-50"
                    >
                      <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-2 mb-2">
                        <div>
                          <h4 className="font-bold text-slate-800">
                            {ticket.title}
                          </h4>
                          <p className="text-xs font-medium text-slate-500 mt-0.5">
                            Submitted on{" "}
                            {new Date(ticket.createdAt).toLocaleDateString("en-GB")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {ticket.priority === "emergency" && (
                            <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider bg-rose-100 px-2 py-0.5 rounded-full">
                              Emergency
                            </span>
                          )}
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider whitespace-nowrap
                            ${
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
                      </div>
                      <p className="text-sm text-slate-600 mt-2">
                        {ticket.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions Sidebar */}
        <div className="space-y-6">
          {lease.status === "early_termination_offered" && (
            <EarlyTerminationResponse leaseId={lease.id} />
          )}
          <div className="bg-white p-6 rounded-xl border border-blue-100 shadow-sm sticky top-6">
            <h3 className="font-bold text-blue-900 mb-4 uppercase text-xs tracking-wider border-b border-blue-50 pb-2">
              Quick Actions
            </h3>
            <div className="space-y-3">
              <MpesaPaymentButton
                leaseId={lease.id}
                amount={amountForPaymentModal}
                propertyTitle={lease.propertyTitle}
              />
              {lease.status === "active" && <MoveOutButton leaseId={lease.id} />}

              <a
                href="#utilities"
                className="w-full py-3 bg-cyan-50 border border-cyan-200 text-cyan-900 hover:bg-cyan-100 rounded-lg text-sm font-bold transition-colors flex justify-center items-center gap-2"
              >
                💧 View Water &amp; Utilities
              </a>

              <a
                href="#maintenance"
                className="w-full py-3 bg-white border border-blue-200 text-blue-700 hover:bg-blue-50 rounded-lg text-sm font-bold transition-colors flex justify-center items-center gap-2"
              >
                🔧 Request Maintenance
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}