"use client";

import React, { useState } from "react";

type FinanceTab = "collection" | "utilities" | "ledger" | "settlements";

export default function FinancesWorkspace({
  unpaidCount,
  utilityUnitsCount,
  pendingPaymentsCount,
  settlementsCount,
  collectionSection,
  utilitiesSection,
  ledgerSection,
  settlementsSection,
}: {
  unpaidCount: number;
  utilityUnitsCount: number;
  pendingPaymentsCount: number;
  settlementsCount: number;
  collectionSection: React.ReactNode;
  utilitiesSection: React.ReactNode;
  ledgerSection: React.ReactNode;
  settlementsSection: React.ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<FinanceTab>("collection");

  const tabs: {
    id: FinanceTab;
    label: string;
    badge?: number;
    badgeTone?: "rose" | "amber" | "slate";
  }[] = [
    {
      id: "collection",
      label: "Collection & Arrears",
      badge: unpaidCount > 0 ? unpaidCount : undefined,
      badgeTone: "rose",
    },
    ...(utilityUnitsCount > 0
      ? [
          {
            id: "utilities" as FinanceTab,
            label: "Water & Utilities",
            badge: utilityUnitsCount,
            badgeTone: "slate" as const,
          },
        ]
      : []),
    {
      id: "ledger",
      label: "Rent Ledger",
      badge: pendingPaymentsCount > 0 ? pendingPaymentsCount : undefined,
      badgeTone: "amber",
    },
    {
      id: "settlements",
      label: "Expenses & Payouts",
      badge: settlementsCount > 0 ? settlementsCount : undefined,
      badgeTone: "slate",
    },
  ];

  return (
    <div>
      {/* Segmented Workspace Navigation Bar */}
      <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs mb-6 flex flex-wrap gap-1.5">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all inline-flex items-center gap-2 ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                    isActive
                      ? "bg-white/20 text-white"
                      : tab.badgeTone === "rose"
                      ? "bg-rose-100 text-rose-700"
                      : tab.badgeTone === "amber"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Keep panels mounted via CSS so month filters & inputs persist across tab switches */}
      <div className={activeTab === "collection" ? "block" : "hidden"}>
        {collectionSection}
      </div>

      {utilityUnitsCount > 0 && (
        <div className={activeTab === "utilities" ? "block" : "hidden"}>
          {utilitiesSection}
        </div>
      )}

      <div className={activeTab === "ledger" ? "block" : "hidden"}>
        {ledgerSection}
      </div>

      <div className={activeTab === "settlements" ? "block" : "hidden"}>
        {settlementsSection}
      </div>
    </div>
  );
}