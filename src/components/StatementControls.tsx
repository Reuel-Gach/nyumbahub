"use client";

import React from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";

export interface StatementOwnerOption {
  landlordId: string;
  ownerName: string;
  ownerEmail: string;
}

export default function StatementControls({
  owners,
  selectedOwnerId,
  selectedMonth,
  showOwnerSelector,
}: {
  owners: StatementOwnerOption[];
  selectedOwnerId: string;
  selectedMonth: string;
  showOwnerSelector: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function updateQuery(key: "ownerId" | "month", value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="print:hidden bg-white border border-slate-200 rounded-xl p-4 mb-6 shadow-sm flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4">
        {showOwnerSelector && owners.length > 0 && (
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
              Property Owner
            </label>
            <select
              value={selectedOwnerId}
              onChange={(e) => updateQuery("ownerId", e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none min-w-[220px]"
            >
              {owners.map((owner) => (
                <option key={owner.landlordId} value={owner.landlordId}>
                  {owner.ownerName} ({owner.ownerEmail})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
            Statement Month
          </label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => updateQuery("month", e.target.value)}
            className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => window.print()}
        className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg font-bold text-sm transition-colors shadow-sm flex items-center justify-center gap-2"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
          />
        </svg>
        Print / Save as PDF
      </button>
    </div>
  );
}