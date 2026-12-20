"use client";

import React, { useState } from "react";
import { LayoutGroup, motion } from "motion/react";

type MgmtDashboardTab = "tenants" | "properties" | "delegated";

const TAB_PILL_SPRING = {
  type: "spring" as const,
  stiffness: 500,
  damping: 38,
  mass: 0.8,
};

export default function MgmtDashboardWorkspace({
  hasOperationalUnits,
  hasDelegatedUnits,
  isPurePassiveOwner,
  activeTenantsCount,
  managedPropertiesCount,
  delegatedPropertiesCount,
  assignableCount,
  tenantsSection,
  propertiesSection,
  delegatedSection,
}: {
  hasOperationalUnits: boolean;
  hasDelegatedUnits: boolean;
  isPurePassiveOwner: boolean;
  activeTenantsCount: number;
  managedPropertiesCount: number;
  delegatedPropertiesCount: number;
  assignableCount: number;
  tenantsSection: React.ReactNode;
  propertiesSection: React.ReactNode;
  delegatedSection: React.ReactNode;
}) {
  const defaultTab: MgmtDashboardTab = isPurePassiveOwner
    ? "delegated"
    : "tenants";
  const [activeTab, setActiveTab] = useState<MgmtDashboardTab>(defaultTab);

  const tabs: {
    id: MgmtDashboardTab;
    label: string;
    badge: number;
    tone?: "emerald" | "amber" | "slate";
  }[] = [
    ...(hasOperationalUnits
      ? [
          {
            id: "tenants" as MgmtDashboardTab,
            label: "Active Leases",
            badge: activeTenantsCount,
            tone: "emerald" as const,
          },
          {
            id: "properties" as MgmtDashboardTab,
            label: "Managed Units",
            badge: managedPropertiesCount,
            tone: assignableCount > 0 ? ("amber" as const) : ("slate" as const),
          },
        ]
      : []),
    ...(hasDelegatedUnits
      ? [
          {
            id: "delegated" as MgmtDashboardTab,
            label: "Agent-Managed",
            badge: delegatedPropertiesCount,
            tone: "slate" as const,
          },
        ]
      : []),
  ];

  if (tabs.length === 0) return null;

  return (
    <div>
      {/* Single-Row Scrollable Tab Bar */}
      <LayoutGroup id="mgmt-dashboard-tabs">
        <motion.div
          layoutScroll
          role="tablist"
          aria-label="Management dashboard sections"
          className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs mb-5 flex overflow-x-auto gap-1.5 no-scrollbar"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 shrink-0 ${
                  isActive
                    ? "text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {isActive && (
                  <motion.span
                    aria-hidden="true"
                    layoutId="mgmt-dashboard-active-pill"
                    transition={TAB_PILL_SPRING}
                    style={{ borderRadius: 8 }}
                    className="absolute inset-0 bg-slate-900 shadow-xs"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black transition-colors ${
                      isActive
                        ? "bg-white/20 text-white"
                        : tab.tone === "emerald"
                        ? "bg-emerald-100 text-emerald-800"
                        : tab.tone === "amber"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {tab.badge}
                  </span>
                </span>
              </button>
            );
          })}
        </motion.div>
      </LayoutGroup>

      {hasOperationalUnits && (
        <>
          <div className={activeTab === "tenants" ? "block" : "hidden"}>
            {tenantsSection}
          </div>
          <div className={activeTab === "properties" ? "block" : "hidden"}>
            {propertiesSection}
          </div>
        </>
      )}

      {hasDelegatedUnits && (
        <div className={activeTab === "delegated" ? "block" : "hidden"}>
          {delegatedSection}
        </div>
      )}
    </div>
  );
}