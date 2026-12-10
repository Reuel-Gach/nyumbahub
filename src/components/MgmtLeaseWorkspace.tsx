"use client";

import React, { useState } from "react";

type MgmtLeaseTab = "financials" | "contract" | "maintenance";

export default function MgmtLeaseWorkspace({
  openTicketsCount,
  financialsSection,
  contractSection,
  maintenanceSection,
}: {
  openTicketsCount: number;
  financialsSection: React.ReactNode;
  contractSection: React.ReactNode;
  maintenanceSection: React.ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<MgmtLeaseTab>("financials");

  const tabs: {
    id: MgmtLeaseTab;
    label: string;
    badge?: number;
  }[] = [
    { id: "financials", label: "Financials & ROI" },
    { id: "contract", label: "Contract & Tenant" },
    {
      id: "maintenance",
      label: "Maintenance",
      badge: openTicketsCount > 0 ? openTicketsCount : undefined,
    },
  ];

  return (
    <div>
      <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs mb-5 flex overflow-x-auto gap-1.5 no-scrollbar">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all inline-flex items-center gap-1.5 ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className={activeTab === "financials" ? "block" : "hidden"}>
        {financialsSection}
      </div>

      <div className={activeTab === "contract" ? "block" : "hidden"}>
        {contractSection}
      </div>

      <div className={activeTab === "maintenance" ? "block" : "hidden"}>
        {maintenanceSection}
      </div>
    </div>
  );
}