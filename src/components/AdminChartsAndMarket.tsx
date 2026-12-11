"use client";

import React from "react";
import { AdminDashboardData } from "@/lib/actions/admin";

interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

function SvgDonutChart({
  title,
  subtitle,
  centerTop,
  centerBottom,
  segments,
}: {
  title: string;
  subtitle: string;
  centerTop: string;
  centerBottom: string;
  segments: DonutSegment[];
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 36;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
      <div>
        <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>

      <div className="my-4 flex items-center justify-center gap-5 sm:gap-6">
        <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="transparent"
              stroke="#f1f5f9"
              strokeWidth="12"
            />
            {total > 0 &&
              segments.map((seg) => {
                if (seg.value <= 0) return null;
                const fraction = seg.value / total;
                const dashLength = fraction * circumference;
                const dashOffset = -cumulativePercent * circumference;
                cumulativePercent += fraction;

                return (
                  <circle
                    key={seg.label}
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="12"
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-base sm:text-lg font-black text-slate-900 leading-none">
              {centerTop}
            </span>
            <span className="text-[10px] font-bold uppercase text-slate-400 mt-1">
              {centerBottom}
            </span>
          </div>
        </div>

        <div className="space-y-2 min-w-0 flex-1">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
            return (
              <div
                key={seg.label}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-600 font-semibold truncate">
                    {seg.label}
                  </span>
                </div>
                <span className="font-extrabold text-slate-900 shrink-0">
                  {seg.value}{" "}
                  <span className="text-[10px] font-medium text-slate-400">
                    ({pct}%)
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AdminChartsSection({ data }: { data: AdminDashboardData }) {
  const { stats, charts } = data;

  const maxMonthly = Math.max(
    1,
    ...charts.monthlyRevenue.map((m) => m.collected + m.pending)
  );

  const totalPaymentChannels =
    charts.paymentMethods.mpesa +
    charts.paymentMethods.bank +
    charts.paymentMethods.cash;

  const channelRows = [
    {
      label: "M-Pesa",
      amount: charts.paymentMethods.mpesa,
      color: "bg-emerald-600",
    },
    {
      label: "Bank Transfer",
      amount: charts.paymentMethods.bank,
      color: "bg-blue-600",
    },
    {
      label: "Cash",
      amount: charts.paymentMethods.cash,
      color: "bg-amber-500",
    },
  ];

  return (
    <div className="space-y-4">
      {/* Row 1: Two Pie / Donut Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SvgDonutChart
          title="Unit Occupancy Split"
          subtitle={`${stats.distinctBuildingsCount} buildings • ${stats.standaloneUnitsCount} standalone units`}
          centerTop={`${stats.occupancyRatePercent}%`}
          centerBottom="Occupied"
          segments={[
            {
              label: "Occupied",
              value: stats.occupiedProperties,
              color: "#2563eb",
            },
            {
              label: "Vacant",
              value: stats.availableProperties,
              color: "#10b981",
            },
          ]}
        />

        <SvgDonutChart
          title="User Roles Breakdown"
          subtitle={`${stats.claimedUsersCount} claimed • ${stats.shadowProfilesCount} shadow • ${stats.pushUsersCount} push-enabled`}
          centerTop={`${stats.totalUsers}`}
          centerBottom="Accounts"
          segments={[
            {
              label: "Tenants",
              value: stats.tenantsCount,
              color: "#0ea5e9",
            },
            {
              label: "Landlords",
              value: stats.landlordsCount,
              color: "#4f46e5",
            },
            {
              label: "Agents",
              value: stats.agentsCount,
              color: "#10b981",
            },
            {
              label: "Admins",
              value: stats.adminsCount,
              color: "#f59e0b",
            },
          ]}
        />
      </div>

      {/* Row 2: 6-Month Rent Graph + Payment Channels Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                6-Month Rent Collection Trend
              </h3>
              <p className="text-xs text-slate-500">
                Completed vs. pending receipts across the platform
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                Verified
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" />
                Pending
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-40 pt-4 px-1 border-b border-slate-100">
            {charts.monthlyRevenue.map((m) => {
              const collectedHeight = Math.round(
                (m.collected / maxMonthly) * 100
              );
              const pendingHeight = Math.round((m.pending / maxMonthly) * 100);
              return (
                <div
                  key={m.monthKey}
                  className="flex flex-col items-center h-full justify-end gap-1.5"
                >
                  <span className="text-[10px] font-bold text-slate-500">
                    {m.collected > 0
                      ? `${Math.round(m.collected / 1000)}k`
                      : "0"}
                  </span>
                  <div className="w-full max-w-[36px] h-28 bg-slate-50 rounded-t-lg flex flex-col justify-end overflow-hidden border border-slate-100">
                    {pendingHeight > 0 && (
                      <div
                        style={{ height: `${pendingHeight}%` }}
                        className="w-full bg-amber-400 transition-all"
                        title={`Pending: Ksh ${m.pending.toLocaleString()}`}
                      />
                    )}
                    {collectedHeight > 0 && (
                      <div
                        style={{ height: `${collectedHeight}%` }}
                        className="w-full bg-emerald-600 transition-all"
                        title={`Verified: Ksh ${m.collected.toLocaleString()}`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-6 gap-2 sm:gap-3 pt-2 px-1 text-center">
            {charts.monthlyRevenue.map((m) => (
              <span
                key={m.monthKey}
                className="text-[11px] font-bold text-slate-600"
              >
                {m.label}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Payment Channels
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Share of Ksh {stats.verifiedRentVolume.toLocaleString()} verified
              volume
            </p>

            <div className="mt-4 space-y-3.5">
              {channelRows.map((ch) => {
                const pct =
                  totalPaymentChannels > 0
                    ? Math.round((ch.amount / totalPaymentChannels) * 100)
                    : 0;
                return (
                  <div key={ch.label}>
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                      <span className="text-slate-700">{ch.label}</span>
                      <span className="text-slate-900">
                        Ksh {ch.amount.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full ${ch.color}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Owner Payouts
              </span>
              <span className="font-black text-slate-900">
                Ksh {stats.totalRemittedToOwners.toLocaleString()}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Utilities Billed
              </span>
              <span className="font-black text-slate-900">
                Ksh {stats.totalUtilitiesBilled.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminMarketDataSection({ data }: { data: AdminDashboardData }) {
  const { stats, charts, market } = data;
  const maxBucketCount = Math.max(
    1,
    ...charts.priceBuckets.map((b) => b.count)
  );
  const maxLocationAvgRent = Math.max(
    1,
    ...market.byLocation.map((l) => l.avgRent)
  );

  return (
    <div className="space-y-5">
      {/* Market Valuation & Pricing KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Gross Monthly Inventory
          </span>
          <span className="text-lg sm:text-2xl font-black text-slate-900 mt-1 block">
            Ksh {stats.totalMonthlyPortfolioValue.toLocaleString()}
          </span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            Across {stats.totalProperties} total doors
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Active Monthly Rent Roll
          </span>
          <span className="text-lg sm:text-2xl font-black text-emerald-700 mt-1 block">
            Ksh {stats.activeMonthlyRentRoll.toLocaleString()}
          </span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            {stats.activeLeasesCount} contracted leases
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Average Market Rent
          </span>
          <span className="text-lg sm:text-2xl font-black text-blue-600 mt-1 block">
            Ksh {stats.avgMarketRent.toLocaleString()}
          </span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            Median: Ksh {stats.medianMarketRent.toLocaleString()}/mo
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Portfolio Structure
          </span>
          <span className="text-lg sm:text-2xl font-black text-indigo-600 mt-1 block">
            {stats.distinctBuildingsCount} Blocks
          </span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            + {stats.standaloneUnitsCount} standalone properties
          </span>
        </div>
      </div>

      {/* Price Tier Distribution Graph */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              Rent Price Tier Distribution
            </h3>
            <p className="text-xs text-slate-500">
              Supply &amp; vacancy breakdown across monthly rent brackets
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {charts.priceBuckets.map((bucket) => {
            const fillPct = Math.round((bucket.count / maxBucketCount) * 100);
            return (
              <div
                key={bucket.label}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                  <span>{bucket.label}</span>
                  <span className="text-blue-600">{bucket.count} units</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden my-2">
                  <div
                    style={{ width: `${fillPct}%` }}
                    className="h-full bg-blue-600 rounded-full"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  {bucket.vacant} vacant •{" "}
                  {Math.max(0, bucket.count - bucket.vacant)} occupied
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Market Performance by Location / Area */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
            Market Data by Location / Corridor
          </h3>
          <p className="text-xs text-slate-500">
            Average monthly rent, price range, and occupancy rate per area
          </p>
        </div>

        {market.byLocation.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No property location data available yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {market.byLocation.map((loc) => {
              const rentBarPct = Math.round(
                (loc.avgRent / maxLocationAvgRent) * 100
              );
              return (
                <div
                  key={loc.location}
                  className="p-4 sm:px-6 sm:py-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-slate-900 text-sm">
                        📍 {loc.location}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        {loc.totalUnits}{" "}
                        {loc.totalUnits === 1 ? "unit" : "units"} ({loc.vacantUnits}{" "}
                        vacant)
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-xs sm:text-sm font-black text-blue-600">
                        Avg Ksh {loc.avgRent.toLocaleString()}/mo
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        Range: Ksh {loc.minRent.toLocaleString()} –{" "}
                        {loc.maxRent.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${rentBarPct}%` }}
                        className="h-full bg-indigo-600 rounded-full"
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-600 shrink-0">
                      {loc.occupancyRate}% occupied
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Market Performance by Unit Sub-Type */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
            Market Data by Unit Type
          </h3>
          <p className="text-xs text-slate-500">
            Demand and rent benchmarks across property categories
          </p>
        </div>

        {market.bySubType.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No unit type data available yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {market.bySubType.map((st) => (
              <div
                key={`${st.category}-${st.subType}`}
                className="p-4 sm:px-6 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {st.subType}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                      {st.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {st.totalUnits} total • {st.occupiedUnits} occupied •{" "}
                    {st.vacantUnits} vacant ({st.occupancyRate}% occupancy)
                  </p>
                </div>

                <div className="sm:text-right">
                  <span className="text-xs sm:text-sm font-black text-emerald-700">
                    Avg Ksh {st.avgRent.toLocaleString()}/mo
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    Ksh {st.minRent.toLocaleString()} –{" "}
                    {st.maxRent.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}