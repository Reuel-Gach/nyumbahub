"use client";

import React, { useState } from "react";

export type LeaseWorkspaceTab =
  | "overview"
  | "utilities"
  | "maintenance"
  | "terms";

export default function TenantLeaseWorkspace({
  initialTab = "overview",
  utilityCount,
  openTicketsCount,
  overviewSection,
  utilitiesSection,
  maintenanceSection,
  termsSection,
}: {
  initialTab?: LeaseWorkspaceTab;
  utilityCount: number;
  openTicketsCount: number;
  overviewSection: React.ReactNode;
  utilitiesSection: React.ReactNode;
  maintenanceSection: React.ReactNode;
  termsSection: React.ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<LeaseWorkspaceTab>(initialTab);

  const tabs: {
    id: LeaseWorkspaceTab;
    label: string;
    badge?: number;
    tone?: "cyan" | "amber";
  }[] = [
    { id: "overview", label: "Rent & Receipts" },
    {
      id: "utilities",
      label: "Water & Utilities",
      badge: utilityCount > 0 ? utilityCount : undefined,
      tone: "cyan",
    },
    {
      id: "maintenance",
      label: "Maintenance",
      badge: openTicketsCount > 0 ? openTicketsCount : undefined,
      tone: "amber",
    },
    { id: "terms", label: "Lease Terms" },
  ];

  return (
    <div>
      {/* Horizontal Scrollable / Wrapped Segmented Tab Bar */}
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
                      : tab.tone === "amber"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-cyan-100 text-cyan-800"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className={activeTab === "overview" ? "block" : "hidden"}>
        {overviewSection}
      </div>

      <div className={activeTab === "utilities" ? "block" : "hidden"}>
        {utilitiesSection}
      </div>

      <div className={activeTab === "maintenance" ? "block" : "hidden"}>
        {maintenanceSection}
      </div>

      <div className={activeTab === "terms" ? "block" : "hidden"}>
        {termsSection}
      </div>
    </div>
  );
}