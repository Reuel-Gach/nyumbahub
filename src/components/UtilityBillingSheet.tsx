"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  getUtilitySheetForMonth,
  saveUtilityReadingsBatch,
  UtilityMeterRow,
  UtilitySheetData,
} from "@/lib/actions/utilities";

export default function UtilityBillingSheet({
  initialSheet,
}: {
  initialSheet: UtilitySheetData;
}) {
  const router = useRouter();
  const [sheet, setSheet] = useState<UtilitySheetData>(initialSheet);
  const [rows, setRows] = useState<UtilityMeterRow[]>(initialSheet.rows);
  const [selectedBuilding, setSelectedBuilding] = useState<string>("ALL");
  const [bulkRate, setBulkRate] = useState<number>(150);
  const [bulkGarbage, setBulkGarbage] = useState<number>(200);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [isLoadingMonth, startMonthTransition] = useTransition();

  function handleMonthChange(newMonth: string) {
    setFeedback(null);
    startMonthTransition(async () => {
      const updated = await getUtilitySheetForMonth(newMonth);
      setSheet(updated);
      setRows(updated.rows);
    });
  }

  function recalculateRow(
    row: UtilityMeterRow,
    patch: Partial<UtilityMeterRow>
  ): UtilityMeterRow {
    const next = { ...row, ...patch };
    const units = Math.max(
      0,
      Number(((next.currentReading || 0) - (next.previousReading || 0)).toFixed(2))
    );
    const water = Math.round(units * (next.ratePerUnit || 0));
    const total = water + (next.garbageCharge || 0) + (next.otherCharges || 0);

    return {
      ...next,
      unitsConsumed: units,
      waterCharge: water,
      totalUtilityAmount: total,
    };
  }

  function updateRow(leaseId: string, patch: Partial<UtilityMeterRow>) {
    setRows((prev) =>
      prev.map((row) => (row.leaseId === leaseId ? recalculateRow(row, patch) : row))
    );
  }

  const visibleRows = rows.filter((row) => {
    if (selectedBuilding === "ALL") return true;
    if (selectedBuilding === "STANDALONE") return !row.buildingName;
    return row.buildingName === selectedBuilding;
  });

  function applyBulkRateToVisible() {
    const visibleIds = new Set(visibleRows.map((r) => r.leaseId));
    setRows((prev) =>
      prev.map((row) =>
        visibleIds.has(row.leaseId)
          ? recalculateRow(row, { ratePerUnit: Math.max(0, bulkRate || 0) })
          : row
      )
    );
  }

  function applyBulkGarbageToVisible() {
    const visibleIds = new Set(visibleRows.map((r) => r.leaseId));
    setRows((prev) =>
      prev.map((row) =>
        visibleIds.has(row.leaseId)
          ? recalculateRow(row, { garbageCharge: Math.max(0, bulkGarbage || 0) })
          : row
      )
    );
  }

  async function handleSaveVisibleReadings() {
    if (visibleRows.length === 0) return;
    setIsSaving(true);
    setFeedback(null);

    try {
      const result = await saveUtilityReadingsBatch({
        billingMonth: sheet.month,
        entries: visibleRows.map((r) => ({
          leaseId: r.leaseId,
          previousReading: r.previousReading,
          currentReading: r.currentReading,
          ratePerUnit: r.ratePerUnit,
          garbageCharge: r.garbageCharge,
          otherCharges: r.otherCharges,
          notes: r.notes,
        })),
      });

      const savedIds = new Set(visibleRows.map((r) => r.leaseId));
      setRows((prev) =>
        prev.map((r) => (savedIds.has(r.leaseId) ? { ...r, isSavedForMonth: true } : r))
      );

      setFeedback({
        type: "ok",
        text: `Saved utility bills for ${result.savedCount} ${
          result.savedCount === 1 ? "unit" : "units"
        }. Balances updated in the Arrears Tracker above.`,
      });
      router.refresh();
    } catch (error: any) {
      setFeedback({
        type: "err",
        text: error.message || "Failed to save meter readings.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  const totalUnitsUsed = visibleRows.reduce((s, r) => s + r.unitsConsumed, 0);
  const totalWaterBilled = visibleRows.reduce((s, r) => s + r.waterCharge, 0);
  const totalGarbageBilled = visibleRows.reduce((s, r) => s + r.garbageCharge, 0);
  const grandTotalUtilities = visibleRows.reduce((s, r) => s + r.totalUtilityAmount, 0);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
      {/* Header */}
      <div className="bg-cyan-950 text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold">
              Water &amp; Utility Sub-Meter Billing
            </h2>
            <span className="text-xs font-bold bg-cyan-400/20 text-cyan-200 border border-cyan-300/30 px-2.5 py-0.5 rounded-full">
              {totalUnitsUsed.toFixed(1)} m³ total
            </span>
          </div>
          <p className="text-xs text-cyan-200/80 mt-0.5">
            Enter monthly water meter readings and garbage fees per door—automatically added to tenant rent bills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={sheet.month}
            onChange={(e) => handleMonthChange(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-cyan-900 border border-cyan-700 text-white text-sm font-bold outline-none"
          />
          <button
            type="button"
            onClick={handleSaveVisibleReadings}
            disabled={isSaving || visibleRows.length === 0}
            className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs px-4 py-2 rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {isSaving
              ? "Saving..."
              : `Save ${visibleRows.length} ${visibleRows.length === 1 ? "Bill" : "Bills"}`}
          </button>
        </div>
      </div>

      {/* Building Filter & Bulk Rate/Garbage Toolbar */}
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        {/* Building Selector */}
        <div className="space-y-1">
          <label className="block text-[11px] font-bold text-slate-500 uppercase">
            Filter by Building / Plot
          </label>
          <select
            value={selectedBuilding}
            onChange={(e) => setSelectedBuilding(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 min-w-[210px]"
          >
            <option value="ALL">All Managed Units ({rows.length})</option>
            {sheet.buildings.map((b) => (
              <option key={b} value={b}>
                🏢 {b}
              </option>
            ))}
            {rows.some((r) => !r.buildingName) && (
              <option value="STANDALONE">Standalone Units</option>
            )}
          </select>
        </div>

        {/* Bulk Rate & Garbage Controls */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-500 uppercase">
              Water Rate (Ksh/Unit)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={bulkRate}
                onChange={(e) => setBulkRate(Number(e.target.value))}
                className="w-24 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold"
              />
              <button
                type="button"
                onClick={applyBulkRateToVisible}
                className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold"
              >
                Apply All
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-500 uppercase">
              Garbage Fee (Ksh)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={bulkGarbage}
                onChange={(e) => setBulkGarbage(Number(e.target.value))}
                className="w-24 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold"
              />
              <button
                type="button"
                onClick={applyBulkGarbageToVisible}
                className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold"
              >
                Apply All
              </button>
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-6 py-3 text-xs font-bold border-b ${
            feedback.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-700 border-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Meter Readings Table */}
      <div className={`overflow-x-auto ${isLoadingMonth ? "opacity-60" : ""}`}>
        {visibleRows.length > 0 ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                <th className="px-4 py-3">Door &amp; Tenant</th>
                <th className="px-3 py-3">Prev Reading</th>
                <th className="px-3 py-3">Curr Reading</th>
                <th className="px-3 py-3 text-right">Units</th>
                <th className="px-3 py-3">Rate (Ksh)</th>
                <th className="px-3 py-3 text-right">Water Bill</th>
                <th className="px-3 py-3">Garbage (Ksh)</th>
                <th className="px-4 py-3 text-right">Total Utilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {visibleRows.map((row) => {
                const invalidReading = row.currentReading < row.previousReading;

                return (
                  <tr key={row.leaseId} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-800 text-sm">
                          {row.unitNumber ? `Door ${row.unitNumber}` : row.propertyTitle}
                        </span>
                        {row.isSavedForMonth && (
                          <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                            Saved
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500">
                        {row.tenantName}
                        {row.buildingName ? ` • ${row.buildingName}` : ""}
                      </p>
                    </td>

                    <td className="px-3 py-3">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={row.previousReading}
                        onChange={(e) =>
                          updateRow(row.leaseId, {
                            previousReading: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="w-24 px-2 py-1.5 border border-slate-300 rounded font-mono text-slate-700 bg-slate-50"
                      />
                    </td>

                    <td className="px-3 py-3">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={row.currentReading}
                        onChange={(e) =>
                          updateRow(row.leaseId, {
                            currentReading: parseFloat(e.target.value) || 0,
                          })
                        }
                        className={`w-24 px-2 py-1.5 border rounded font-mono font-bold ${
                          invalidReading
                            ? "border-rose-400 bg-rose-50 text-rose-700"
                            : "border-cyan-300 bg-white text-slate-900 focus:ring-2 focus:ring-cyan-500 outline-none"
                        }`}
                      />
                    </td>

                    <td className="px-3 py-3 text-right font-mono font-bold text-cyan-800 whitespace-nowrap">
                      {row.unitsConsumed.toFixed(2)}
                    </td>

                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={0}
                        value={row.ratePerUnit}
                        onChange={(e) =>
                          updateRow(row.leaseId, {
                            ratePerUnit: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="w-20 px-2 py-1.5 border border-slate-300 rounded text-slate-700"
                      />
                    </td>

                    <td className="px-3 py-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                      Ksh {row.waterCharge.toLocaleString()}
                    </td>

                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={0}
                        value={row.garbageCharge}
                        onChange={(e) =>
                          updateRow(row.leaseId, {
                            garbageCharge: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="w-24 px-2 py-1.5 border border-slate-300 rounded text-slate-700"
                      />
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span className="text-sm font-black text-slate-900">
                        Ksh {row.totalUtilityAmount.toLocaleString()}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-50 border-t border-slate-200 text-xs font-bold text-slate-700">
              <tr>
                <td colSpan={3} className="px-4 py-3">
                  Totals ({visibleRows.length} units)
                </td>
                <td className="px-3 py-3 text-right font-mono text-cyan-800">
                  {totalUnitsUsed.toFixed(2)} m³
                </td>
                <td className="px-3 py-3"></td>
                <td className="px-3 py-3 text-right">
                  Ksh {totalWaterBilled.toLocaleString()}
                </td>
                <td className="px-3 py-3">
                  Ksh {totalGarbageBilled.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right text-sm font-black text-cyan-950">
                  Ksh {grandTotalUtilities.toLocaleString()}
                </td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <div className="text-center py-10 px-4">
            <p className="text-sm font-medium text-slate-500">
              No active tenant leases found for {sheet.periodLabel}.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}