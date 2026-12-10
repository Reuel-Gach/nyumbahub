"use client";

import React, { useState, useTransition } from "react";
import {
  getMonthlyCollectionStatus,
  MonthlyCollectionRow,
  MonthlyCollectionSummary,
} from "@/lib/actions/payments";
import LogPaymentForm from "@/components/LogPaymentForm";

function buildWhatsAppReminderUrl(row: MonthlyCollectionRow, periodLabel: string): string | null {
  if (!row.tenantPhone) return null;
  const digits = row.tenantPhone.replace(/\D/g, "");
  if (!digits) return null;

  const waPhone =
    digits.length === 10 && digits.startsWith("0")
      ? `254${digits.slice(1)}`
      : digits.length === 9
      ? `254${digits}`
      : digits;

  const message =
    row.collectionStatus === "partial"
      ? `Hello ${row.tenantName}, friendly reminder regarding ${periodLabel} rent for ${row.propertyTitle}. We have received Ksh ${row.verifiedPaid.toLocaleString()} out of Ksh ${row.expectedRent.toLocaleString()}. Kindly settle the remaining balance of Ksh ${row.balanceDue.toLocaleString()}. Thank you.`
      : `Hello ${row.tenantName}, friendly reminder that ${periodLabel} rent of Ksh ${row.expectedRent.toLocaleString()} for ${row.propertyTitle} is due. Kindly share your M-Pesa confirmation code once paid. Thank you.`;

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

export default function MonthlyCollectionTracker({
  initialSummary,
}: {
  initialSummary: MonthlyCollectionSummary;
}) {
  const [summary, setSummary] = useState<MonthlyCollectionSummary>(initialSummary);
  const [statusFilter, setStatusFilter] = useState<"all" | "unpaid" | "partial" | "paid">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isPending, startTransition] = useTransition();

  function refreshMonth(targetMonth: string) {
    startTransition(async () => {
      const updated = await getMonthlyCollectionStatus(targetMonth);
      setSummary(updated);
    });
  }

  const filteredRows = summary.rows.filter((row) => {
    if (statusFilter === "unpaid" && row.collectionStatus !== "unpaid") return false;
    if (statusFilter === "partial" && row.collectionStatus !== "partial") return false;
    if (
      statusFilter === "paid" &&
      row.collectionStatus !== "paid" &&
      row.collectionStatus !== "overpaid"
    ) {
      return false;
    }

    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase();
      const matchUnit = row.propertyTitle.toLowerCase().includes(q);
      const matchTenant = row.tenantName.toLowerCase().includes(q);
      const matchBuilding = (row.buildingName || "").toLowerCase().includes(q);
      if (!matchUnit && !matchTenant && !matchBuilding) return false;
    }

    return true;
  });

  // Default payment date inside selected month if viewing a past month
  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const defaultModalDate =
    summary.month === currentMonthStr
      ? new Date().toISOString().split("T")[0]
      : `${summary.month}-05`;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
      {/* Header & Month Selector */}
      <div className="bg-slate-900 text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold">
              Monthly Rent Collection &amp; Arrears Tracker
            </h2>
            <span className="text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2.5 py-0.5 rounded-full">
              {summary.collectionRatePercent}% Collected
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-0.5">
            Door-by-door payment status for {summary.periodLabel} ({summary.rows.length} occupied{" "}
            {summary.rows.length === 1 ? "unit" : "units"}).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-300 uppercase">Month:</label>
          <input
            type="month"
            value={summary.month}
            onChange={(e) => refreshMonth(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm font-bold focus:ring-2 focus:ring-emerald-400 outline-none"
          />
        </div>
      </div>

      {/* Collection Progress Bar & Summary Strip */}
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <span className="text-emerald-700">
            Collected: Ksh {summary.totalCollected.toLocaleString()} / Ksh{" "}
            {summary.totalExpected.toLocaleString()}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            {summary.totalPending > 0 && (
              <span className="text-amber-700">
                Pending Approval: Ksh {summary.totalPending.toLocaleString()}
              </span>
            )}
            <span className={summary.totalArrears > 0 ? "text-rose-700" : "text-slate-500"}>
              Outstanding Arrears: Ksh {summary.totalArrears.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${summary.collectionRatePercent}%` }}
          />
        </div>

        {/* Filter Pills & Search */}
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                statusFilter === "all"
                  ? "bg-slate-800 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              All ({summary.rows.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("unpaid")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                statusFilter === "unpaid"
                  ? "bg-rose-600 text-white"
                  : "bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100"
              }`}
            >
              Unpaid ({summary.unpaidCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("partial")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                statusFilter === "partial"
                  ? "bg-amber-600 text-white"
                  : "bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100"
              }`}
            >
              Partial ({summary.partialCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("paid")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                statusFilter === "paid"
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100"
              }`}
            >
              Paid ({summary.paidCount})
            </button>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search door, building, or tenant..."
            className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 outline-none sm:w-64"
          />
        </div>
      </div>

      {/* Door-by-Door Arrears & Collection Table */}
      <div className={`overflow-x-auto ${isPending ? "opacity-60" : ""}`}>
        {filteredRows.length > 0 ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                <th className="px-6 py-3.5">Door / Unit</th>
                <th className="px-6 py-3.5">Tenant</th>
                <th className="px-6 py-3.5 text-right">Monthly Rent</th>
                <th className="px-6 py-3.5 text-right">Paid ({summary.month})</th>
                <th className="px-6 py-3.5 text-right">Balance Due</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRows.map((row) => {
                const whatsappUrl =
                  row.collectionStatus === "unpaid" || row.collectionStatus === "partial"
                    ? buildWhatsAppReminderUrl(row, summary.periodLabel)
                    : null;

                return (
                  <tr
                    key={row.leaseId}
                    className={`transition-colors ${
                      row.collectionStatus === "unpaid"
                        ? "bg-rose-50/25 hover:bg-rose-50/50"
                        : row.collectionStatus === "partial"
                        ? "bg-amber-50/25 hover:bg-amber-50/50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-bold text-slate-800">{row.propertyTitle}</p>
                      {row.buildingName && (
                        <p className="text-xs text-slate-500">{row.buildingName}</p>
                      )}
                    </td>

                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-800">{row.tenantName}</p>
                      {row.tenantPhone && (
                        <p className="text-xs font-mono text-slate-500">+{row.tenantPhone}</p>
                      )}
                    </td>

                    <td className="px-6 py-3.5 text-right whitespace-nowrap font-semibold text-slate-700">
                      Ksh {row.expectedRent.toLocaleString()}
                    </td>

                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <span className="font-bold text-emerald-700">
                        Ksh {row.verifiedPaid.toLocaleString()}
                      </span>
                      {row.pendingReview > 0 && (
                        <span className="block text-[11px] font-semibold text-amber-700">
                          + {row.pendingReview.toLocaleString()} pending
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      {row.balanceDue > 0 ? (
                        <span className="font-black text-rose-700">
                          Ksh {row.balanceDue.toLocaleString()}
                        </span>
                      ) : row.overpaidCredit > 0 ? (
                        <span className="text-xs font-bold text-blue-700">
                          +Ksh {row.overpaidCredit.toLocaleString()} credit
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">Ksh 0</span>
                      )}
                    </td>

                    <td className="px-6 py-3.5 whitespace-nowrap">
                      {row.collectionStatus === "paid" && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                          Paid
                        </span>
                      )}
                      {row.collectionStatus === "overpaid" && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                          Overpaid
                        </span>
                      )}
                      {row.collectionStatus === "partial" && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                          Partial
                        </span>
                      )}
                      {row.collectionStatus === "unpaid" && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                          Unpaid
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      {row.canManage ? (
                        <div className="inline-flex items-center justify-end gap-2">
                          {row.balanceDue > 0 && (
                            <LogPaymentForm
                              variant="row"
                              buttonLabel={
                                row.collectionStatus === "partial"
                                  ? "Record Balance"
                                  : "Log Rent"
                              }
                              preselectedLease={{
                                id: row.leaseId,
                                rentAmount: row.expectedRent,
                                propertyTitle: row.propertyTitle,
                                tenantName: row.tenantName,
                              }}
                              defaultAmount={row.balanceDue}
                              defaultDate={defaultModalDate}
                              onSuccess={() => refreshMonth(summary.month)}
                            />
                          )}
                          {whatsappUrl && (
                            <a
                              href={whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Send WhatsApp rent reminder"
                              className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 transition-colors"
                            >
                              Remind
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Agent Managed</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="text-center py-10 px-4">
            <p className="text-sm font-medium text-slate-500">
              {summary.rows.length === 0
                ? `No active tenant leases found for ${summary.periodLabel}.`
                : "No doors match the current filter."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}