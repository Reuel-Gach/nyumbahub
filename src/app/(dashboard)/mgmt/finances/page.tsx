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
    <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 mt-4">
      <div className="mb-4">
        <Link
          href="/mgmt/dashboard"
          className="text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors flex items-center gap-1 w-fit"
        >
          &larr; Back to Dashboard
        </Link>
      </div>

      {/* Header with 1 Primary Action + 1 Consolidated Menu */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-800">
            Financial Ledger &amp; Owner Remittances
          </h1>
          <p className="text-slate-500 mt-1">
            Track monthly rent collections, water sub-meter billing, agency fees,
            repair deductions, and owner payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {managedLeases.length > 0 && (
            <LogPaymentForm activeLeases={managedLeases} />
          )}

          <ActionMenu
            label="Finance Actions"
            variant="secondary"
            items={[
              {
                label: "Monthly Owner Statement",
                href: "/mgmt/finances/statement",
                icon: "📄",
                description: "Generate printable monthly owner report",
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

      {/* Analytics KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl">
          <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider block mb-1">
            Verified Gross Rent
          </span>
          <span className="text-2xl font-black text-emerald-700">
            Ksh {verifiedGross.toLocaleString()}
          </span>
          {pendingPayments.length > 0 && (
            <span className="block text-[11px] font-semibold text-emerald-700/80 mt-1">
              + Ksh {pendingAmount.toLocaleString()} pending review (
              {pendingPayments.length})
            </span>
          )}
        </div>

        <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl">
          <span className="text-xs font-bold text-amber-800 uppercase tracking-wider block mb-1">
            Fees &amp; Repair Deductions
          </span>
          <span className="text-2xl font-black text-amber-800">
            - Ksh {(totalAgencyCommission + totalRepairDeductions).toLocaleString()}
          </span>
          <span className="block text-[11px] font-semibold text-amber-800/80 mt-1">
            Fee: {totalAgencyCommission.toLocaleString()} | Repairs:{" "}
            {totalRepairDeductions.toLocaleString()}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-5 rounded-2xl">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Remitted to Owner
          </span>
          <span className="text-2xl font-black text-slate-800">
            Ksh {totalRemittedToOwner.toLocaleString()}
          </span>
          <span className="block text-[11px] font-semibold text-slate-500 mt-1">
            Out of Ksh {netOwnerEntitlement.toLocaleString()} net entitlement
          </span>
        </div>

        <div
          className={`p-5 rounded-2xl border ${
            balanceDueToOwner > 0
              ? "bg-blue-50 border-blue-200"
              : "bg-emerald-50/70 border-emerald-200"
          }`}
        >
          <span
            className={`text-xs font-bold uppercase tracking-wider block mb-1 ${
              balanceDueToOwner > 0 ? "text-blue-800" : "text-emerald-800"
            }`}
          >
            Balance Due to Owner
          </span>
          <span
            className={`text-2xl font-black ${
              balanceDueToOwner > 0 ? "text-blue-700" : "text-emerald-700"
            }`}
          >
            Ksh {balanceDueToOwner.toLocaleString()}
          </span>
          <span
            className={`block text-[11px] font-semibold mt-1 ${
              balanceDueToOwner > 0 ? "text-blue-700/80" : "text-emerald-700/80"
            }`}
          >
            {balanceDueToOwner > 0
              ? "Awaiting agent disbursement"
              : balanceDueToOwner === 0
              ? "Fully settled"
              : "Advance payout credit"}
          </span>
        </div>
      </div>

      {/* Tabbed Workspace */}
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
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800">
                Rent Collections History
              </h2>
              {pendingPayments.length > 0 && (
                <span className="text-xs font-bold bg-amber-100 text-amber-800 px-3 py-1 rounded-full">
                  {pendingPayments.length} awaiting confirmation
                </span>
              )}
            </div>

            {ledgerData.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                      <th className="px-6 py-4">Date</th>
                      <th className="px-6 py-4">Unit &amp; Tenant</th>
                      <th className="px-6 py-4">Method &amp; Ref</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4 text-right">
                        Amount &amp; Fee Split (Ksh)
                      </th>
                      <th className="px-6 py-4 text-right">Actions</th>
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
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 font-medium">
                            {new Date(payment.date).toLocaleDateString("en-GB")}
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm font-bold text-slate-800">
                              {payment.propertyTitle}
                            </p>
                            {!payment.isDelegatedToAgent && (
                              <p className="text-xs text-slate-500">
                                {payment.tenantName}
                              </p>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold uppercase ${
                                payment.method === "m-pesa"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {payment.method === "m-pesa"
                                ? "🟢 M-PESA"
                                : payment.method === "cash"
                                ? "💵 CASH"
                                : "🏦 BANK"}
                            </span>
                            {payment.reference && (
                              <p className="text-xs text-slate-600 mt-1 font-mono font-semibold">
                                {payment.reference}
                              </p>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {payment.status === "completed" && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                                Verified
                              </span>
                            )}
                            {payment.status === "pending" && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                                Pending Review
                              </span>
                            )}
                            {payment.status === "failed" && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                                Rejected
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <span className="block text-base font-black text-slate-800">
                              {payment.amount.toLocaleString()}
                            </span>
                            {feeRate > 0 && (
                              <span className="block text-[11px] text-slate-500">
                                Fee: -{rowFee.toLocaleString()} | After Fee:{" "}
                                {rowNetBeforeRepairs.toLocaleString()}
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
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
            ) : (
              <div className="text-center py-14 px-4">
                <h3 className="text-lg font-medium text-slate-900 mb-1">
                  No payments recorded yet
                </h3>
                <p className="text-slate-500 text-sm">
                  When tenants submit M-Pesa receipts or you log payments, they
                  appear here.
                </p>
              </div>
            )}
          </div>
        }
        settlementsSection={
          <div className="space-y-8">
            {/* Repair & Expense Deductions */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-rose-50/70 border-b border-rose-100 px-6 py-4 flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-bold text-rose-950">
                    Repair &amp; Expense Deductions
                  </h2>
                  <p className="text-xs text-rose-800">
                    Itemized maintenance receipts deducted from gross rent
                    before owner remittance.
                  </p>
                </div>
                <span className="text-xs font-bold bg-rose-100 text-rose-800 px-3 py-1 rounded-full">
                  Total Deducted: Ksh {totalRepairDeductions.toLocaleString()}
                </span>
              </div>

              {expensesData.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Unit &amp; Repair Details</th>
                        <th className="px-6 py-4">Category &amp; Receipt</th>
                        <th className="px-6 py-4">Billing Treatment</th>
                        <th className="px-6 py-4 text-right">Amount (Ksh)</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expensesData.map((expense) => (
                        <tr
                          key={expense.id}
                          className="hover:bg-slate-50 transition-colors"
                        >
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 font-medium">
                            {new Date(expense.expenseDate).toLocaleDateString(
                              "en-GB"
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm font-bold text-slate-800">
                              {expense.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              🏠 {expense.propertyTitle}
                            </p>
                            {expense.notes && (
                              <p className="text-xs text-slate-400 mt-0.5 italic">
                                {expense.notes}
                              </p>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <span className="inline-block px-2.5 py-0.5 rounded-md text-xs font-bold uppercase bg-slate-100 text-slate-700">
                              {expense.category}
                            </span>
                            {expense.receiptReference && (
                              <p className="text-xs text-slate-600 mt-1 font-mono font-semibold">
                                Ref: {expense.receiptReference}
                              </p>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {expense.deductFromOwner ? (
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                                Deducted from Owner
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
                                Agency Absorbed
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <span
                              className={`text-base font-black ${
                                expense.deductFromOwner
                                  ? "text-rose-700"
                                  : "text-slate-600"
                              }`}
                            >
                              {expense.deductFromOwner ? "-" : ""}
                              {expense.amount.toLocaleString()}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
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
              ) : (
                <div className="text-center py-12 px-4">
                  <p className="text-slate-500 text-sm font-medium">
                    No repair or maintenance expenses logged yet.
                  </p>
                </div>
              )}
            </div>

            {/* Owner Remittance Payouts */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-blue-50/70 border-b border-blue-100 px-6 py-4 flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-bold text-blue-950">
                    Owner Remittance Payouts
                  </h2>
                  <p className="text-xs text-blue-800">
                    Verified net rent disbursements transferred from managing
                    agent to property owner.
                  </p>
                </div>
                <span className="text-xs font-bold bg-blue-100 text-blue-800 px-3 py-1 rounded-full">
                  Total Disbursed: Ksh {totalRemittedToOwner.toLocaleString()}
                </span>
              </div>

              {remittancesData.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Owner &amp; Unit</th>
                        <th className="px-6 py-4">Period &amp; Agency</th>
                        <th className="px-6 py-4">Channel &amp; Ref</th>
                        <th className="px-6 py-4 text-right">
                          Amount Disbursed (Ksh)
                        </th>
                        <th className="px-6 py-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {remittancesData.map((remit) => (
                        <tr
                          key={remit.id}
                          className="hover:bg-slate-50 transition-colors"
                        >
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 font-medium">
                            {new Date(remit.remittanceDate).toLocaleDateString(
                              "en-GB"
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm font-bold text-slate-800">
                              {remit.ownerName || remit.ownerEmail}
                            </p>
                            <p className="text-xs text-slate-500">
                              🏢 {remit.propertyTitle || "All Managed Units"}
                            </p>
                            {remit.notes && (
                              <p className="text-xs text-slate-400 mt-0.5 italic">
                                {remit.notes}
                              </p>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <span className="inline-block px-2.5 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-800 border border-blue-100">
                              {remit.periodLabel || "Monthly Payout"}
                            </span>
                            <p className="text-xs text-slate-500 mt-1">
                              By{" "}
                              {remit.agencyName ||
                                remit.agentName ||
                                "Managing Agent"}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold uppercase ${
                                remit.paymentMethod === "m-pesa"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {remit.paymentMethod === "m-pesa"
                                ? "🟢 M-PESA"
                                : remit.paymentMethod === "cash"
                                ? "💵 CASH"
                                : "🏦 BANK"}
                            </span>
                            {remit.referenceNumber && (
                              <p className="text-xs text-slate-600 mt-1 font-mono font-semibold">
                                {remit.referenceNumber}
                              </p>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <span className="text-base font-black text-blue-700">
                              Ksh {remit.amount.toLocaleString()}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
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
              ) : (
                <div className="text-center py-12 px-4">
                  <p className="text-slate-500 text-sm font-medium">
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