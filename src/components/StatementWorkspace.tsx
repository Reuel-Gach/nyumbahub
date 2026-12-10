"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";

export interface StatementPaymentRow {
  id: string;
  date: string;
  propertyTitle: string;
  tenantName: string;
  isDelegatedToAgent: boolean;
  method: string;
  reference: string | null;
  amount: number;
  agentId: string | null;
  agencyFeePercent: number;
  landlordId: string;
}

export interface StatementExpenseRow {
  id: string;
  date: string;
  title: string;
  propertyTitle: string;
  category: string;
  receiptReference: string | null;
  deductFromOwner: boolean;
  amount: number;
  landlordId: string;
}

export interface StatementRemittanceRow {
  id: string;
  date: string;
  ownerName: string;
  propertyTitle: string;
  periodLabel: string | null;
  paymentMethod: string;
  referenceNumber: string | null;
  amount: number;
  landlordId: string;
}

export interface StatementOwnerOption {
  landlordId: string;
  ownerName: string;
  ownerEmail: string;
}

function formatMonthLabel(ym: string) {
  if (ym === "all") return "All Periods (Cumulative)";
  const [y, m] = ym.split("-");
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  if (isNaN(dt.getTime())) return ym;
  return dt.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function StatementWorkspace({
  issuerName,
  issuerEmail,
  payments,
  expenses,
  remittances,
  owners,
}: {
  issuerName: string;
  issuerEmail: string;
  payments: StatementPaymentRow[];
  expenses: StatementExpenseRow[];
  remittances: StatementRemittanceRow[];
  owners: StatementOwnerOption[];
}) {
  // Collect all distinct YYYY-MM periods across payments, expenses & remittances
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    payments.forEach((p) => set.add(p.date.slice(0, 7)));
    expenses.forEach((e) => set.add(e.date.slice(0, 7)));
    remittances.forEach((r) => set.add(r.date.slice(0, 7)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [payments, expenses, remittances]);

  const [selectedMonth, setSelectedMonth] = useState<string>(
    availableMonths[0] || "all"
  );
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>("all");

  const filteredPayments = useMemo(
    () =>
      payments.filter((p) => {
        const matchMonth =
          selectedMonth === "all" || p.date.startsWith(selectedMonth);
        const matchOwner =
          selectedOwnerId === "all" || p.landlordId === selectedOwnerId;
        return matchMonth && matchOwner;
      }),
    [payments, selectedMonth, selectedOwnerId]
  );

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((e) => {
        const matchMonth =
          selectedMonth === "all" || e.date.startsWith(selectedMonth);
        const matchOwner =
          selectedOwnerId === "all" || e.landlordId === selectedOwnerId;
        return matchMonth && matchOwner;
      }),
    [expenses, selectedMonth, selectedOwnerId]
  );

  const filteredRemittances = useMemo(
    () =>
      remittances.filter((r) => {
        const matchMonth =
          selectedMonth === "all" || r.date.startsWith(selectedMonth);
        const matchOwner =
          selectedOwnerId === "all" || r.landlordId === selectedOwnerId;
        return matchMonth && matchOwner;
      }),
    [remittances, selectedMonth, selectedOwnerId]
  );

  // Financial Reconciliation Math
  const verifiedGross = filteredPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalAgencyCommission = filteredPayments.reduce((sum, p) => {
    const feeRate = p.agentId ? p.agencyFeePercent : 0;
    return sum + Math.round(p.amount * (feeRate / 100));
  }, 0);

  const totalRepairDeductions = filteredExpenses
    .filter((e) => e.deductFromOwner)
    .reduce((sum, e) => sum + e.amount, 0);

  const netOwnerEntitlement =
    verifiedGross - totalAgencyCommission - totalRepairDeductions;

  const totalRemitted = filteredRemittances.reduce(
    (sum, r) => sum + r.amount,
    0
  );

  const closingBalanceDue = netOwnerEntitlement - totalRemitted;

  const selectedOwnerObj =
    selectedOwnerId !== "all"
      ? owners.find((o) => o.landlordId === selectedOwnerId)
      : owners.length === 1
      ? owners[0]
      : undefined;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 mt-2 print:max-w-none print:p-0 print:m-0">
      {/* Hide global top navigation when printing */}
      <style jsx global>{`
        @media print {
          nav,
          header {
            display: none !important;
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* Minimalist Top Bar (Hidden on Print) */}
      <div className="print:hidden mb-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <Link
              href="/mgmt/finances"
              className="text-xs sm:text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors inline-flex items-center gap-1 mb-1"
            >
              &larr; Finances
            </Link>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800">
              Owner Statement
            </h1>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold shadow-xs transition-colors inline-flex items-center gap-1.5 shrink-0"
          >
            <span>🖨️ Print / Save PDF</span>
          </button>
        </div>

        {/* Compact Filter Bar */}
        <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Statement Period"
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Periods (Cumulative)</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>

          {owners.length > 1 && (
            <select
              value={selectedOwnerId}
              onChange={(e) => setSelectedOwnerId(e.target.value)}
              aria-label="Property Owner"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Property Owners ({owners.length})</option>
              {owners.map((owner) => (
                <option key={owner.landlordId} value={owner.landlordId}>
                  {owner.ownerName}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* ================================================================
          PRINTABLE A4 STATEMENT DOCUMENT
         ================================================================ */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 sm:p-8 print:border-0 print:shadow-none print:p-0 space-y-6">
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
              {issuerName}
            </p>
            {issuerEmail && (
              <p className="text-xs text-slate-500 mt-0.5">{issuerEmail}</p>
            )}
            {selectedOwnerObj && (
              <div className="mt-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Prepared For
                </span>
                <p className="text-sm font-bold text-slate-800">
                  {selectedOwnerObj.ownerName}
                </p>
                {selectedOwnerObj.ownerEmail && (
                  <p className="text-xs text-slate-500">
                    {selectedOwnerObj.ownerEmail}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="sm:text-right">
            <span className="inline-block px-2.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-black uppercase tracking-wider">
              Remittance Statement
            </span>
            <p className="text-base sm:text-lg font-bold text-slate-900 mt-1.5">
              {formatMonthLabel(selectedMonth)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Issued:{" "}
              {new Date().toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
        </div>

        {/* Compact 2x2 Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Verified Gross
            </span>
            <span className="text-base sm:text-lg font-black text-slate-900 mt-0.5 block">
              Ksh {verifiedGross.toLocaleString()}
            </span>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Agency Fees
            </span>
            <span className="text-base sm:text-lg font-black text-amber-800 mt-0.5 block">
              - Ksh {totalAgencyCommission.toLocaleString()}
            </span>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Repairs Deducted
            </span>
            <span className="text-base sm:text-lg font-black text-rose-700 mt-0.5 block">
              - Ksh {totalRepairDeductions.toLocaleString()}
            </span>
          </div>

          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
              Net Entitlement
            </span>
            <span className="text-base sm:text-lg font-black text-emerald-800 mt-0.5 block">
              Ksh {netOwnerEntitlement.toLocaleString()}
            </span>
          </div>
        </div>

        {/* 1. Verified Rent Collections */}
        <div>
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2.5">
            1. Verified Rent Collections ({filteredPayments.length})
          </h2>

          {filteredPayments.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Unit &amp; Resident</th>
                    <th className="px-3 py-2">Ref</th>
                    <th className="px-3 py-2 text-right">Gross</th>
                    <th className="px-3 py-2 text-right">Fee</th>
                    <th className="px-3 py-2 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((p) => {
                    const feeRate = p.agentId ? p.agencyFeePercent : 0;
                    const fee = Math.round(p.amount * (feeRate / 100));
                    const net = p.amount - fee;
                    return (
                      <tr key={p.id}>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                          {new Date(p.date).toLocaleDateString("en-GB")}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-bold text-slate-800 block">
                            {p.propertyTitle}
                          </span>
                          {!p.isDelegatedToAgent && (
                            <span className="text-[11px] text-slate-500">
                              {p.tenantName}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {p.reference || p.method.toUpperCase()}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-800 whitespace-nowrap">
                          {p.amount.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right text-amber-700 whitespace-nowrap">
                          {fee > 0 ? `-${fee.toLocaleString()}` : "0"}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-slate-900 whitespace-nowrap">
                          {net.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg p-4 text-center">
              No verified rent collections recorded for this period.
            </p>
          )}
        </div>

        {/* 2. Repairs & Maintenance Deductions */}
        <div>
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2.5">
            2. Repairs &amp; Expense Deductions ({filteredExpenses.length})
          </h2>

          {filteredExpenses.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Item &amp; Unit</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Treatment</th>
                    <th className="px-3 py-2 text-right">Deducted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                        {new Date(e.date).toLocaleDateString("en-GB")}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-bold text-slate-800 block">
                          {e.title}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {e.propertyTitle}
                          {e.receiptReference ? ` • Ref ${e.receiptReference}` : ""}
                        </span>
                      </td>
                      <td className="px-3 py-2 uppercase text-[11px] font-semibold text-slate-600">
                        {e.category}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[11px] text-slate-600">
                        {e.deductFromOwner ? "Owner Deducted" : "Agency Absorbed"}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-rose-700 whitespace-nowrap">
                        {e.deductFromOwner
                          ? `-${e.amount.toLocaleString()}`
                          : "0"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg p-4 text-center">
              No repair deductions recorded for this period.
            </p>
          )}
        </div>

        {/* 3. Owner Remittance Disbursements */}
        <div>
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2.5">
            3. Owner Remittance Payouts ({filteredRemittances.length})
          </h2>

          {filteredRemittances.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Recipient &amp; Unit</th>
                    <th className="px-3 py-2">Channel &amp; Ref</th>
                    <th className="px-3 py-2 text-right">Disbursed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRemittances.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                        {new Date(r.date).toLocaleDateString("en-GB")}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-bold text-slate-800 block">
                          {r.ownerName}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {r.propertyTitle}
                          {r.periodLabel ? ` • ${r.periodLabel}` : ""}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {r.paymentMethod.toUpperCase()}
                        {r.referenceNumber ? ` • ${r.referenceNumber}` : ""}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-blue-700 whitespace-nowrap">
                        Ksh {r.amount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg p-4 text-center">
              No remittance payouts recorded for this period.
            </p>
          )}
        </div>

        {/* 4. Final Settlement Reconciliation */}
        <div className="pt-2 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 border-t border-slate-200">
          <div className="text-[11px] text-slate-400 space-y-1">
            <p className="font-semibold text-slate-500">
              NyumbaHub Property Management Ledger
            </p>
            <p>All figures in Kenya Shillings (Ksh). Only verified receipts included.</p>
          </div>

          <div className="w-full sm:w-72 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>Verified Gross Rent</span>
              <span className="font-bold text-slate-900">
                Ksh {verifiedGross.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Less: Agency Fees</span>
              <span className="font-semibold text-amber-700">
                - Ksh {totalAgencyCommission.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Less: Owner Repairs</span>
              <span className="font-semibold text-rose-700">
                - Ksh {totalRepairDeductions.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-900">
              <span>Net Owner Entitlement</span>
              <span>Ksh {netOwnerEntitlement.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Less: Remitted Payouts</span>
              <span className="font-semibold text-blue-700">
                - Ksh {totalRemitted.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-300 text-sm font-black text-slate-900">
              <span>Balance Due</span>
              <span
                className={
                  closingBalanceDue > 0
                    ? "text-blue-700"
                    : "text-emerald-700"
                }
              >
                Ksh {closingBalanceDue.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}