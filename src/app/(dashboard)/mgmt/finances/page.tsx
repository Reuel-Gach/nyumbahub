import React from "react";
import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { eq } from "drizzle-orm";
import {
  getLandlordLedger,
  getMonthlyCollectionStatus,
} from "@/lib/actions/payments";
import { getUtilitySheetForMonth } from "@/lib/actions/utilities";
import { getActiveLeases } from "@/lib/actions/leases";
import { getLandlordProperties } from "@/lib/actions/properties";
import { getPortfolioExpenses } from "@/lib/actions/expenses";
import {
  getPortfolioRemittances,
  getManagedOwnersList,
} from "@/lib/actions/remittances";
import LogPaymentForm from "@/components/LogPaymentForm";
import LogExpenseForm from "@/components/LogExpenseForm";
import RecordRemittanceForm, {
  OwnerPayoutTarget,
} from "@/components/RecordRemittanceForm";
import PaymentActions from "@/components/PaymentActions";
import ExpenseActions from "@/components/ExpenseActions";
import RemittanceActions from "@/components/RemittanceActions";
import MonthlyCollectionTracker from "@/components/MonthlyCollectionTracker";
import UtilityBillingSheet from "@/components/UtilityBillingSheet";
import ActionMenu from "@/components/ActionMenu";
import FinancesWorkspace from "@/components/FinancesWorkspace";

export const dynamic = "force-dynamic";

export default async function FinancesPage() {
  const clerkUser = await currentUser();
  let currentUserId = "";
  if (clerkUser) {
    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));
    if (dbUser) currentUserId = dbUser.id;
  }

  const [
    ledgerData,
    monthlyCollectionSummary,
    utilitySheetData,
    activeLeases,
    allProperties,
    expensesData,
    remittancesData,
    managedOwnersRows,
  ] = await Promise.all([
    getLandlordLedger(),
    getMonthlyCollectionStatus(),
    getUtilitySheetForMonth(),
    getActiveLeases(),
    getLandlordProperties(),
    getPortfolioExpenses(),
    getPortfolioRemittances(),
    getManagedOwnersList(),
  ]);

  const managedLeases = activeLeases.filter(
    (lease) =>
      lease.agentId === currentUserId ||
      (!lease.agentId && lease.landlordId === currentUserId)
  );

  const managedProperties = allProperties
    .filter(
      (p) =>
        p.agentId === currentUserId ||
        (!p.agentId && p.landlordId === currentUserId)
    )
    .map((p) => ({
      id: p.id,
      title: p.title,
      location: p.location,
    }));

  const verifiedPayments = ledgerData.filter((p) => p.status === "completed");
  const pendingPayments = ledgerData.filter((p) => p.status === "pending");

  const verifiedGross = verifiedPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalAgencyCommission = verifiedPayments.reduce((sum, p) => {
    const feePercent = p.agentId ? p.agencyFeePercent : 0;
    return sum + Math.round(p.amount * (feePercent / 100));
  }, 0);

  const ownerDeductibleExpenses = expensesData.filter((e) => e.deductFromOwner);
  const totalRepairDeductions = ownerDeductibleExpenses.reduce(
    (sum, e) => sum + e.amount,
    0
  );

  const netOwnerEntitlement =
    verifiedGross - totalAgencyCommission - totalRepairDeductions;

  const totalRemittedToOwner = remittancesData.reduce(
    (sum, r) => sum + r.amount,
    0
  );

  const balanceDueToOwner = netOwnerEntitlement - totalRemittedToOwner;
  const pendingAmount = pendingPayments.reduce((sum, p) => sum + p.amount, 0);

  const ownerMap = new Map<string, OwnerPayoutTarget>();
  for (const row of managedOwnersRows) {
    if (!ownerMap.has(row.landlordId)) {
      const ownerVerifiedNet = verifiedPayments
        .filter(
          (p) => p.landlordId === row.landlordId && p.agentId === currentUserId
        )
        .reduce((sum, p) => {
          const fee = Math.round(p.amount * ((p.agencyFeePercent || 0) / 100));
          return sum + (p.amount - fee);
        }, 0);

      const ownerRepairs = ownerDeductibleExpenses
        .filter(
          (e) => e.landlordId === row.landlordId && e.agentId === currentUserId
        )
        .reduce((sum, e) => sum + e.amount, 0);

      const ownerAlreadyRemitted = remittancesData
        .filter(
          (r) => r.landlordId === row.landlordId && r.agentId === currentUserId
        )
        .reduce((sum, r) => sum + r.amount, 0);

      ownerMap.set(row.landlordId, {
        landlordId: row.landlordId,
        ownerName: row.ownerName || row.ownerEmail,
        ownerEmail: row.ownerEmail,
        balanceDue: ownerVerifiedNet - ownerRepairs - ownerAlreadyRemitted,
        properties: [],
      });
    }
    ownerMap.get(row.landlordId)!.properties.push({
      id: row.propertyId,
      title: row.propertyTitle,
    });
  }
  const ownerTargets = Array.from(ownerMap.values());

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      {/* Compact Header with Single-Row Mobile Actions */}
      <div className="mb-5">
        <Link
          href="/mgmt/dashboard"
          className="text-xs sm:text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors inline-flex items-center gap-1 mb-2"
        >
          &larr; Dashboard
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
              Finances &amp; Remittances
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Rent collections, utility bills, repairs &amp; owner payouts
            </p>
          </div>

          <div className="flex items-center gap-2">
            {managedLeases.length > 0 && (
              <LogPaymentForm activeLeases={managedLeases} />
            )}

            <ActionMenu
              label="Actions"
              variant="secondary"
              align="auto"
              items={[
                {
                  label: "Monthly Owner Statement",
                  href: "/mgmt/finances/statement",
                  icon: "📄",
                  description: "Printable monthly owner report",
                },
              ]}
            >
              {ownerTargets.length > 0 && (
                <RecordRemittanceForm ownerTargets={ownerTargets} />
              )}
              {managedProperties.length > 0 && (
                <LogExpenseForm managedProperties={managedProperties} />
              )}
            </ActionMenu>
          </div>
        </div>
      </div>

      {/* Compact 2x2 KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-5">
        <div className="bg-emerald-50 border border-emerald-200 p-3.5 sm:p-5 rounded-xl">
          <span className="text-[10px] sm:text-xs font-bold text-emerald-800 uppercase tracking-wider block">
            Verified Gross
          </span>
          <span className="text-lg sm:text-2xl font-black text-emerald-700 mt-0.5 block">
            Ksh {verifiedGross.toLocaleString()}
          </span>
          {pendingPayments.length > 0 && (
            <span className="block text-[11px] font-semibold text-emerald-700/80 mt-0.5">
              +{pendingAmount.toLocaleString()} pending ({pendingPayments.length})
            </span>
          )}
        </div>

        <div className="bg-amber-50 border border-amber-200 p-3.5 sm:p-5 rounded-xl">
          <span className="text-[10px] sm:text-xs font-bold text-amber-800 uppercase tracking-wider block">
            Fees &amp; Repairs
          </span>
          <span className="text-lg sm:text-2xl font-black text-amber-800 mt-0.5 block">
            - Ksh {(totalAgencyCommission + totalRepairDeductions).toLocaleString()}
          </span>
          <span className="block text-[11px] font-semibold text-amber-800/80 mt-0.5">
            Fee {totalAgencyCommission.toLocaleString()} • Repairs{" "}
            {totalRepairDeductions.toLocaleString()}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-3.5 sm:p-5 rounded-xl">
          <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider block">
            Remitted to Owner
          </span>
          <span className="text-lg sm:text-2xl font-black text-slate-800 mt-0.5 block">
            Ksh {totalRemittedToOwner.toLocaleString()}
          </span>
          <span className="block text-[11px] font-semibold text-slate-500 mt-0.5">
            Of {netOwnerEntitlement.toLocaleString()} net
          </span>
        </div>

        <div
          className={`p-3.5 sm:p-5 rounded-xl border ${
            balanceDueToOwner > 0
              ? "bg-blue-50 border-blue-200"
              : "bg-emerald-50/70 border-emerald-200"
          }`}
        >
          <span
            className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider block ${
              balanceDueToOwner > 0 ? "text-blue-800" : "text-emerald-800"
            }`}
          >
            Owner Balance Due
          </span>
          <span
            className={`text-lg sm:text-2xl font-black mt-0.5 block ${
              balanceDueToOwner > 0 ? "text-blue-700" : "text-emerald-700"
            }`}
          >
            Ksh {balanceDueToOwner.toLocaleString()}
          </span>
          <span
            className={`block text-[11px] font-semibold mt-0.5 ${
              balanceDueToOwner > 0 ? "text-blue-700/80" : "text-emerald-700/80"
            }`}
          >
            {balanceDueToOwner > 0
              ? "Awaiting payout"
              : balanceDueToOwner === 0
              ? "Settled"
              : "Advance credit"}
          </span>
        </div>
      </div>

      {/* Zero-Scroll Tabbed Workspace */}
      <FinancesWorkspace
        unpaidCount={
          monthlyCollectionSummary.unpaidCount +
          monthlyCollectionSummary.partialCount
        }
        utilityUnitsCount={utilitySheetData.rows.length}
        pendingPaymentsCount={pendingPayments.length}
        settlementsCount={expensesData.length + remittancesData.length}
        collectionSection={
          <MonthlyCollectionTracker initialSummary={monthlyCollectionSummary} />
        }
        utilitiesSection={
          utilitySheetData.rows.length > 0 ? (
            <UtilityBillingSheet initialSheet={utilitySheetData} />
          ) : null
        }
        ledgerSection={
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3.5 flex justify-between items-center">
              <h2 className="text-sm sm:text-base font-bold text-slate-800">
                Rent Collections ({ledgerData.length})
              </h2>
              {pendingPayments.length > 0 && (
                <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                  {pendingPayments.length} pending
                </span>
              )}
            </div>

            {ledgerData.length > 0 ? (
              <>
                {/* Mobile Card List (No horizontal clipping) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {ledgerData.map((payment) => {
                    const feeRate = payment.agentId
                      ? payment.agencyFeePercent
                      : 0;
                    const rowFee = Math.round(payment.amount * (feeRate / 100));

                    return (
                      <div
                        key={payment.paymentId}
                        className={`p-4 space-y-2.5 ${
                          payment.status === "pending" ? "bg-amber-50/40" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-800 truncate">
                              {payment.propertyTitle}
                            </p>
                            <p className="text-xs text-slate-500">
                              {!payment.isDelegatedToAgent &&
                                `${payment.tenantName} • `}
                              {new Date(payment.date).toLocaleDateString(
                                "en-GB"
                              )}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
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

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                payment.method === "m-pesa"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {payment.method}
                            </span>
                            {payment.reference && (
                              <span className="text-xs font-mono font-semibold text-slate-600">
                                {payment.reference}
                              </span>
                            )}
                          </div>

                          <div className="text-right">
                            <span className="text-sm font-black text-slate-900">
                              Ksh {payment.amount.toLocaleString()}
                            </span>
                            {feeRate > 0 && (
                              <span className="block text-[10px] text-slate-500">
                                Fee: -{rowFee.toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-1 flex justify-end">
                          <PaymentActions
                            payment={{
                              id: payment.paymentId,
                              amount: payment.amount,
                              method: payment.method || "m-pesa",
                              reference: payment.reference,
                              status: payment.status,
                            }}
                            readOnly={payment.isDelegatedToAgent}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                        <th className="px-6 py-3.5">Date</th>
                        <th className="px-6 py-3.5">Unit &amp; Tenant</th>
                        <th className="px-6 py-3.5">Method &amp; Ref</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5 text-right">
                          Amount &amp; Fee (Ksh)
                        </th>
                        <th className="px-6 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ledgerData.map((payment) => {
                        const feeRate = payment.agentId
                          ? payment.agencyFeePercent
                          : 0;
                        const rowFee = Math.round(
                          payment.amount * (feeRate / 100)
                        );
                        const rowNetBeforeRepairs = payment.amount - rowFee;

                        return (
                          <tr
                            key={payment.paymentId}
                            className={`transition-colors ${
                              payment.status === "pending"
                                ? "bg-amber-50/40 hover:bg-amber-50/70"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <td className="px-6 py-3.5 whitespace-nowrap text-sm text-slate-600 font-medium">
                              {new Date(payment.date).toLocaleDateString(
                                "en-GB"
                              )}
                            </td>
                            <td className="px-6 py-3.5">
                              <p className="text-sm font-bold text-slate-800">
                                {payment.propertyTitle}
                              </p>
                              {!payment.isDelegatedToAgent && (
                                <p className="text-xs text-slate-500">
                                  {payment.tenantName}
                                </p>
                              )}
                            </td>
                            <td className="px-6 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold uppercase ${
                                  payment.method === "m-pesa"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {payment.method}
                              </span>
                              {payment.reference && (
                                <p className="text-xs text-slate-600 mt-1 font-mono font-semibold">
                                  {payment.reference}
                                </p>
                              )}
                            </td>
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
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
                                  ? "Pending Review"
                                  : "Rejected"}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-right whitespace-nowrap">
                              <span className="block text-sm font-black text-slate-800">
                                {payment.amount.toLocaleString()}
                              </span>
                              {feeRate > 0 && (
                                <span className="block text-[11px] text-slate-500">
                                  Fee: -{rowFee.toLocaleString()} | Net:{" "}
                                  {rowNetBeforeRepairs.toLocaleString()}
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <PaymentActions
                                payment={{
                                  id: payment.paymentId,
                                  amount: payment.amount,
                                  method: payment.method || "m-pesa",
                                  reference: payment.reference,
                                  status: payment.status,
                                }}
                                readOnly={payment.isDelegatedToAgent}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="text-center py-10 px-4">
                <p className="text-slate-500 text-sm">
                  No payments recorded yet.
                </p>
              </div>
            )}
          </div>
        }
        settlementsSection={
          <div className="space-y-5">
            {/* Repair & Expense Deductions */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              <div className="bg-rose-50/70 border-b border-rose-100 px-4 sm:px-6 py-3.5 flex justify-between items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-rose-950">
                  Repair &amp; Expense Deductions
                </h2>
                <span className="text-[11px] font-bold bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full shrink-0">
                  - Ksh {totalRepairDeductions.toLocaleString()}
                </span>
              </div>

              {expensesData.length > 0 ? (
                <>
                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {expensesData.map((expense) => (
                      <div key={expense.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-800">
                              {expense.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {expense.propertyTitle} •{" "}
                              {new Date(
                                expense.expenseDate
                              ).toLocaleDateString("en-GB")}
                            </p>
                          </div>
                          <span
                            className={`text-sm font-black shrink-0 ${
                              expense.deductFromOwner
                                ? "text-rose-700"
                                : "text-slate-600"
                            }`}
                          >
                            {expense.deductFromOwner ? "-" : ""}Ksh{" "}
                            {expense.amount.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                            {expense.category}
                          </span>
                          <ExpenseActions
                            expenseId={expense.id}
                            readOnly={expense.isDelegatedToAgent}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                          <th className="px-6 py-3.5">Date</th>
                          <th className="px-6 py-3.5">Repair &amp; Unit</th>
                          <th className="px-6 py-3.5">Category</th>
                          <th className="px-6 py-3.5">Treatment</th>
                          <th className="px-6 py-3.5 text-right">Amount</th>
                          <th className="px-6 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expensesData.map((expense) => (
                          <tr key={expense.id} className="hover:bg-slate-50">
                            <td className="px-6 py-3.5 whitespace-nowrap text-sm text-slate-600">
                              {new Date(
                                expense.expenseDate
                              ).toLocaleDateString("en-GB")}
                            </td>
                            <td className="px-6 py-3.5">
                              <p className="text-sm font-bold text-slate-800">
                                {expense.title}
                              </p>
                              <p className="text-xs text-slate-500">
                                {expense.propertyTitle}
                              </p>
                            </td>
                            <td className="px-6 py-3.5">
                              <span className="px-2 py-0.5 rounded text-xs font-bold uppercase bg-slate-100 text-slate-700">
                                {expense.category}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                  expense.deductFromOwner
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {expense.deductFromOwner
                                  ? "Owner Deducted"
                                  : "Agency Absorbed"}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-right whitespace-nowrap font-black text-sm text-rose-700">
                              {expense.deductFromOwner ? "-" : ""}
                              {expense.amount.toLocaleString()}
                            </td>
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <ExpenseActions
                                expenseId={expense.id}
                                readOnly={expense.isDelegatedToAgent}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="text-center py-8 px-4">
                  <p className="text-slate-500 text-xs sm:text-sm">
                    No repair or maintenance expenses logged yet.
                  </p>
                </div>
              )}
            </div>

            {/* Owner Remittance Payouts */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              <div className="bg-blue-50/70 border-b border-blue-100 px-4 sm:px-6 py-3.5 flex justify-between items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-blue-950">
                  Owner Remittance Payouts
                </h2>
                <span className="text-[11px] font-bold bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full shrink-0">
                  Ksh {totalRemittedToOwner.toLocaleString()}
                </span>
              </div>

              {remittancesData.length > 0 ? (
                <>
                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {remittancesData.map((remit) => (
                      <div key={remit.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-800">
                              {remit.ownerName || remit.ownerEmail}
                            </p>
                            <p className="text-xs text-slate-500">
                              {remit.propertyTitle || "All Units"} •{" "}
                              {new Date(
                                remit.remittanceDate
                              ).toLocaleDateString("en-GB")}
                            </p>
                          </div>
                          <span className="text-sm font-black text-blue-700 shrink-0">
                            Ksh {remit.amount.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                            {remit.periodLabel || "Payout"} •{" "}
                            {remit.paymentMethod.toUpperCase()}
                          </span>
                          <RemittanceActions
                            remittanceId={remit.id}
                            canDelete={remit.canDelete}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                          <th className="px-6 py-3.5">Date</th>
                          <th className="px-6 py-3.5">Owner &amp; Unit</th>
                          <th className="px-6 py-3.5">Period</th>
                          <th className="px-6 py-3.5">Channel</th>
                          <th className="px-6 py-3.5 text-right">Disbursed</th>
                          <th className="px-6 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {remittancesData.map((remit) => (
                          <tr key={remit.id} className="hover:bg-slate-50">
                            <td className="px-6 py-3.5 whitespace-nowrap text-sm text-slate-600">
                              {new Date(
                                remit.remittanceDate
                              ).toLocaleDateString("en-GB")}
                            </td>
                            <td className="px-6 py-3.5">
                              <p className="text-sm font-bold text-slate-800">
                                {remit.ownerName || remit.ownerEmail}
                              </p>
                              <p className="text-xs text-slate-500">
                                {remit.propertyTitle || "All Managed Units"}
                              </p>
                            </td>
                            <td className="px-6 py-3.5">
                              <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-50 text-blue-800">
                                {remit.periodLabel || "Monthly Payout"}
                              </span>
                            </td>
                            <td className="px-6 py-3.5">
                              <span className="px-2 py-0.5 rounded text-xs font-bold uppercase bg-emerald-100 text-emerald-700">
                                {remit.paymentMethod}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-right whitespace-nowrap font-black text-sm text-blue-700">
                              Ksh {remit.amount.toLocaleString()}
                            </td>
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <RemittanceActions
                                remittanceId={remit.id}
                                canDelete={remit.canDelete}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="text-center py-8 px-4">
                  <p className="text-slate-500 text-xs sm:text-sm">
                    No owner remittance payouts recorded yet.
                  </p>
                </div>
              )}
            </div>
          </div>
        }
      />
    </div>
  );
}