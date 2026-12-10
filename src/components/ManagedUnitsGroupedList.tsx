"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import StatusDropdown from "./StatusDropdown";
import AssignTenantModal from "./AssignTenantModal";
import PropertyActions from "./PropertyActions";

export interface ManagedUnitItem {
  id: string;
  landlordId: string;
  agentId: string | null;
  agencyFeePercent: number;
  buildingName: string | null;
  unitNumber: string | null;
  title: string;
  subType: string;
  imageUrl: string | null;
  pricePerMonth: number;
  location: string;
  isAvailable: boolean;
  ownerName: string | null;
  activeLease?: {
    id: string;
    tenantName: string;
    status: string;
  } | null;
}

interface BuildingGroup {
  key: string;
  isBuilding: boolean;
  buildingName: string;
  location: string;
  imageUrl: string | null;
  ownerName: string | null;
  isManagedByMeAsAgent: boolean;
  agencyFeePercent: number;
  units: ManagedUnitItem[];
  totalRent: number;
  occupiedCount: number;
  vacantCount: number;
  unassignedCount: number;
}

export default function ManagedUnitsGroupedList({
  units,
  currentUserId,
  mode = "operational",
}: {
  units: ManagedUnitItem[];
  currentUserId: string;
  mode?: "operational" | "delegated";
}) {
  const [statusFilter, setStatusFilter] = useState<
    "all" | "vacant" | "occupied"
  >("all");
  const [expandedBuildings, setExpandedBuildings] = useState<
    Record<string, boolean>
  >({});

  const filteredUnits = useMemo(() => {
    if (statusFilter === "vacant") {
      return units.filter((u) => u.isAvailable);
    }
    if (statusFilter === "occupied") {
      return units.filter((u) => !u.isAvailable);
    }
    return units;
  }, [units, statusFilter]);

  const { buildingGroups, standaloneUnits } = useMemo(() => {
    const map = new Map<string, BuildingGroup>();
    const standalone: ManagedUnitItem[] = [];

    for (const unit of filteredUnits) {
      const cleanBuilding = unit.buildingName?.trim();
      if (!cleanBuilding) {
        standalone.push(unit);
        continue;
      }

      const key = `${unit.landlordId}::${cleanBuilding.toLowerCase()}`;
      const existing = map.get(key);

      if (!existing) {
        map.set(key, {
          key,
          isBuilding: true,
          buildingName: cleanBuilding,
          location: unit.location,
          imageUrl: unit.imageUrl,
          ownerName: unit.ownerName,
          isManagedByMeAsAgent: unit.agentId === currentUserId,
          agencyFeePercent: unit.agencyFeePercent,
          units: [unit],
          totalRent: unit.pricePerMonth,
          occupiedCount: unit.isAvailable ? 0 : 1,
          vacantCount: unit.isAvailable ? 1 : 0,
          unassignedCount: unit.activeLease ? 0 : 1,
        });
      } else {
        existing.units.push(unit);
        existing.totalRent += unit.pricePerMonth;
        if (unit.isAvailable) existing.vacantCount += 1;
        else existing.occupiedCount += 1;
        if (!unit.activeLease) existing.unassignedCount += 1;
        if (!existing.imageUrl && unit.imageUrl) {
          existing.imageUrl = unit.imageUrl;
        }
      }
    }

    const groups = Array.from(map.values());
    for (const group of groups) {
      group.units.sort((a, b) =>
        (a.unitNumber || a.title).localeCompare(
          b.unitNumber || b.title,
          undefined,
          { numeric: true, sensitivity: "base" }
        )
      );
    }

    return { buildingGroups: groups, standaloneUnits: standalone };
  }, [filteredUnits, currentUserId]);

  const toggleBuilding = (key: string) => {
    setExpandedBuildings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    for (const g of buildingGroups) next[g.key] = true;
    setExpandedBuildings(next);
  };

  const collapseAll = () => {
    setExpandedBuildings({});
  };

  const totalVacant = units.filter((u) => u.isAvailable).length;
  const totalOccupied = units.length - totalVacant;
  const unassignedTotal = units.filter((u) => !u.activeLease).length;
  const anyExpanded = buildingGroups.some((g) => expandedBuildings[g.key]);

  const renderDoorRow = (p: ManagedUnitItem, insideBuilding: boolean) => {
    const isManagedByMeAsAgent = p.agentId === currentUserId;
    const hasActiveLease = Boolean(p.activeLease);

    if (mode === "delegated") {
      const gross = p.pricePerMonth || 0;
      const feePercent = p.agencyFeePercent || 0;
      const feeAmount = Math.round(gross * (feePercent / 100));
      const netPayout = gross - feeAmount;

      return (
        <div
          key={p.id}
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            insideBuilding
              ? "px-3.5 py-2.5 bg-white hover:bg-slate-50/80"
              : "p-4 sm:px-6 sm:py-4 hover:bg-slate-50"
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                {insideBuilding && p.unitNumber
                  ? `Door ${p.unitNumber}`
                  : p.title}
              </p>
              {insideBuilding && (
                <span className="text-[11px] text-slate-400 font-medium">
                  • {p.subType}
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  p.isAvailable
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {p.isAvailable ? "Vacant" : "Occupied"}
              </span>
            </div>
            {!insideBuilding && (
              <p className="text-xs text-slate-500 mt-0.5">📍 {p.location}</p>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs shrink-0">
            <span className="text-slate-500">
              Gross Ksh {gross.toLocaleString()} (-{feePercent}%)
            </span>
            <span className="font-black text-emerald-700">
              Net Ksh {netPayout.toLocaleString()}
            </span>
          </div>
        </div>
      );
    }

    return (
      <div
        key={p.id}
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
          insideBuilding
            ? "px-3.5 py-3 bg-white hover:bg-slate-50/80"
            : "p-4 sm:px-6 sm:py-4 hover:bg-slate-50"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {!insideBuilding && p.imageUrl && (
            <img
              src={p.imageUrl}
              alt={p.title}
              className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0 hidden sm:block"
            />
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                {insideBuilding && p.unitNumber
                  ? `Door ${p.unitNumber}`
                  : p.title}
              </h3>

              {insideBuilding && (
                <span className="text-[11px] font-medium text-slate-400">
                  ({p.subType})
                </span>
              )}

              <StatusDropdown propertyId={p.id} isAvailable={p.isAvailable} />

              {p.activeLease ? (
                <Link
                  href={`/mgmt/leases/${p.activeLease.id}`}
                  className="text-[10px] font-bold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full truncate max-w-[160px]"
                  title="Open active lease"
                >
                  👤 {p.activeLease.tenantName} &rarr;
                </Link>
              ) : (
                !p.isAvailable && (
                  <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded">
                    Needs Tenant
                  </span>
                )
              )}
            </div>

            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {!insideBuilding && `📍 ${p.location} • `}
              <span className="font-bold text-slate-700">
                Ksh {p.pricePerMonth.toLocaleString()}/mo
              </span>
              {!insideBuilding && isManagedByMeAsAgent
                ? ` • Owner: ${p.ownerName || "Client"} (${p.agencyFeePercent}%)`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
          {!hasActiveLease && (
            <AssignTenantModal
              preselectedUnit={{
                id: p.id,
                title: p.title,
                location: p.location,
                pricePerMonth: p.pricePerMonth,
                isAvailable: p.isAvailable,
              }}
              variant="row"
            />
          )}
          <PropertyActions propertyId={p.id} />
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Header + Filter Controls */}
      <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-800">
            {mode === "delegated" ? "Agent-Managed Units" : "Managed Units"} (
            {units.length})
          </h2>

          {mode === "operational" && unassignedTotal > 0 && (
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              {unassignedTotal} unassigned
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Occupancy Filter Pills */}
          <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                statusFilter === "all"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All ({units.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("vacant")}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                statusFilter === "vacant"
                  ? "bg-amber-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Vacant ({totalVacant})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("occupied")}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                statusFilter === "occupied"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Occupied ({totalOccupied})
            </button>
          </div>

          {buildingGroups.length > 0 && (
            <button
              type="button"
              onClick={anyExpanded ? collapseAll : expandAll}
              className="hidden sm:inline-block px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700"
            >
              {anyExpanded ? "Collapse Blocks" : "Expand All"}
            </button>
          )}
        </div>
      </div>

      {/* Empty Filter State */}
      {filteredUnits.length === 0 ? (
        <div className="py-10 px-4 text-center">
          <p className="text-sm font-medium text-slate-500">
            No {statusFilter !== "all" ? statusFilter : ""} units match this
            filter.
          </p>
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="mt-2 text-xs font-bold text-blue-600 hover:underline"
            >
              Show all units
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {/* Grouped Multi-Unit Apartment Blocks */}
          {buildingGroups.map((group) => {
            const isOpen = Boolean(expandedBuildings[group.key]);
            const firstUnitId = group.units[0]?.id;

            return (
              <div key={group.key} className="bg-white">
                {/* Collapsible Building Header */}
                <div
                  onClick={() => toggleBuilding(group.key)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleBuilding(group.key);
                    }
                  }}
                  className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/90 cursor-pointer transition-colors select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {group.imageUrl ? (
                      <img
                        src={group.imageUrl}
                        alt={group.buildingName}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center text-lg shrink-0">
                        🏢
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                          🏢 {group.buildingName}
                        </h3>

                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-slate-100 text-slate-700 border border-slate-200">
                          {group.units.length}{" "}
                          {group.units.length === 1 ? "Door" : "Doors"}
                        </span>

                        {group.occupiedCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {group.occupiedCount} Occupied
                          </span>
                        )}

                        {group.vacantCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            {group.vacantCount} Vacant
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        📍 {group.location} •{" "}
                        <span className="font-bold text-slate-700">
                          Roll: Ksh {group.totalRent.toLocaleString()}/mo
                        </span>
                        {group.isManagedByMeAsAgent
                          ? ` • Owner: ${group.ownerName || "Client"} (${group.agencyFeePercent}%)`
                          : ""}
                      </p>
                    </div>
                  </div>

                  {/* Right Summary & Expand Chevron */}
                  <div
                    className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {mode === "operational" && firstUnitId && (
                      <Link
                        href={`/mgmt/properties/${firstUnitId}/edit`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 transition-colors"
                      >
                        + Doors
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleBuilding(group.key)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>{isOpen ? "Hide Doors" : "Manage Doors"}</span>
                      <span className="text-[10px]">{isOpen ? "▲" : "▼"}</span>
                    </button>
                  </div>
                </div>

                {/* Expanded Door-by-Door List */}
                {isOpen && (
                  <div className="bg-slate-50/70 border-t border-slate-200 px-3 sm:px-6 py-3">
                    <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-2xs">
                      {group.units.map((unit) => renderDoorRow(unit, true))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Standalone Single-Unit Properties */}
          {standaloneUnits.map((unit) => renderDoorRow(unit, false))}
        </div>
      )}
    </div>
  );
}