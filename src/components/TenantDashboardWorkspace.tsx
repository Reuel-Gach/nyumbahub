"use client";

import React, { useState } from "react";
import Link from "next/link";
import TourChatButton from "@/components/TourChatButton";
import ActionMenu from "@/components/ActionMenu";

export interface TenantLeaseCardData {
  id: string;
  status: string;
  propertyTitle: string;
  propertyLocation: string;
  buildingName: string | null;
  unitNumber: string | null;
  terminationReason: string | null;
  moveOutDate: Date | string | null;
  baseRent: number;
  utilityTotal: number;
  unitsConsumed: number | null;
  waterCharge: number;
  garbageCharge: number;
  totalDueThisMonth: number;
  verifiedPaid: number;
  pendingReview: number;
  balanceDue: number;
}

export interface TenantTourCardData {
  id: string;
  tourDate: Date;
  status: string;
  message: string | null;
  propertyId: string;
  propertyTitle: string;
  propertyLocation: string;
}

export default function TenantDashboardWorkspace({
  currentMonthStr,
  currentMonthLabel,
  currentUserId,
  leases,
  tours,
}: {
  currentMonthStr: string;
  currentMonthLabel: string;
  currentUserId: string;
  leases: TenantLeaseCardData[];
  tours: TenantTourCardData[];
}) {
  const [activeTab, setActiveTab] = useState<"home" | "tours">("home");
  const [tourFilter, setTourFilter] = useState<"all" | "active" | "past">("all");

  const activeToursCount = tours.filter(
    (t) => t.status === "pending" || t.status === "approved"
  ).length;

  const filteredTours = tours.filter((tour) => {
    if (tourFilter === "active") {
      return tour.status === "pending" || tour.status === "approved";
    }
    if (tourFilter === "past") {
      return tour.status === "completed" || tour.status === "declined";
    }
    return true;
  });

  return (
    <div>
      {/* Top Segmented Tabs — Switch between Home & Tours with zero scrolling */}
      <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs mb-5 grid grid-cols-2 sm:inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("home")}
          className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-2 ${
            activeTab === "home"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>🏡 My Home</span>
          {leases.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === "home"
                  ? "bg-white/20 text-white"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {leases.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("tours")}
          className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-2 ${
            activeTab === "tours"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>📅 Tours</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === "tours"
                ? "bg-white/20 text-white"
                : activeToursCount > 0
                ? "bg-amber-100 text-amber-800"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {tours.length}
          </span>
        </button>
      </div>

      {/* TAB 1: MY HOME, RENT & UTILITIES */}
      {activeTab === "home" && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-visible">
          <div className="bg-emerald-50 px-4 sm:px-6 py-3.5 border-b border-emerald-100 rounded-t-xl flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-bold text-emerald-900">
              Active Tenancy &amp; Bills
            </h2>
            <span className="text-[11px] font-bold bg-white text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
              {currentMonthLabel}
            </span>
          </div>

          {leases.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {leases.map((lease) => (
                <div key={lease.id} className="p-4 sm:p-6 flex flex-col gap-4">
                  {/* Unit Title + Status Pill */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-800 text-lg sm:text-xl">
                          {lease.propertyTitle}
                        </h3>
                        {lease.unitNumber && (
                          <span className="text-[11px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                            Door {lease.unitNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                        📍 {lease.propertyLocation}
                        {lease.buildingName ? ` • ${lease.buildingName}` : ""}
                      </p>
                    </div>

                    {lease.status === "active" ? (
                      <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-bold uppercase tracking-wide">
                        Active
                      </span>
                    ) : lease.status === "pending" ? (
                      <span className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[11px] font-bold uppercase tracking-wide">
                        Pending
                      </span>
                    ) : lease.status === "early_termination_offered" ? (
                      <span className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[11px] font-bold uppercase tracking-wide">
                        Offer Pending
                      </span>
                    ) : lease.status === "move_out_pending" ? (
                      <span className="px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-[11px] font-bold uppercase tracking-wide">
                        Move-Out
                      </span>
                    ) : lease.status === "eviction_notice" ? (
                      <span className="px-3 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-[11px] font-bold uppercase tracking-wide">
                        ⚠️ Notice
                      </span>
                    ) : null}
                  </div>

                  {/* Compact 2x2 Financial Summary */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200/80">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Monthly Rent
                      </span>
                      <span className="text-sm sm:text-base font-black text-slate-900 mt-0.5 block">
                        Ksh {lease.baseRent.toLocaleString()}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-800 block">
                        Water &amp; Utilities
                      </span>
                      <span className="text-sm sm:text-base font-black text-cyan-900 mt-0.5 block">
                        Ksh {lease.utilityTotal.toLocaleString()}
                      </span>
                      {lease.unitsConsumed !== null ? (
                        <span className="text-[11px] text-cyan-700 font-medium block leading-tight mt-0.5">
                          {lease.unitsConsumed.toFixed(1)} m³ (Ksh{" "}
                          {lease.waterCharge.toLocaleString()})
                          {lease.garbageCharge > 0
                            ? ` + ${lease.garbageCharge.toLocaleString()} garbage`
                            : ""}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          Pending meter read
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Total Billed
                      </span>
                      <span className="text-sm sm:text-base font-black text-slate-900 mt-0.5 block">
                        Ksh {lease.totalDueThisMonth.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-emerald-700 font-semibold block mt-0.5">
                        Paid: Ksh {lease.verifiedPaid.toLocaleString()}
                        {lease.pendingReview > 0
                          ? ` (+${lease.pendingReview.toLocaleString()} pending)`
                          : ""}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Balance Due
                      </span>
                      {lease.balanceDue > 0 ? (
                        <>
                          <span className="text-sm sm:text-base font-black text-rose-700 mt-0.5 block">
                            Ksh {lease.balanceDue.toLocaleString()}
                          </span>
                          <span className="text-[11px] text-rose-600 font-semibold block mt-0.5">
                            {lease.verifiedPaid > 0 ? "Partial balance" : "Unpaid"}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-sm sm:text-base font-black text-emerald-700 mt-0.5 block">
                            Ksh 0
                          </span>
                          <span className="text-[11px] text-emerald-600 font-semibold block mt-0.5">
                            Settled ({currentMonthStr})
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Warning Banners */}
                  {lease.status === "eviction_notice" && (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs sm:text-sm">
                      <p className="font-bold">⚠️ Legal Notice to Vacate</p>
                      <p className="mt-1">
                        <strong>Reason:</strong>{" "}
                        {lease.terminationReason || "No reason provided."}
                      </p>
                      <p className="mt-0.5">
                        <strong>Deadline:</strong>{" "}
                        {lease.moveOutDate
                          ? new Date(lease.moveOutDate).toLocaleDateString("en-GB")
                          : "Pending"}
                      </p>
                    </div>
                  )}

                  {lease.status === "move_out_pending" && lease.moveOutDate && (
                    <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs sm:text-sm">
                      📅 Move-out scheduled for{" "}
                      <strong>
                        {new Date(lease.moveOutDate).toLocaleDateString("en-GB")}
                      </strong>
                      .
                    </div>
                  )}

                  {/* Mobile-Friendly Action Bar: Side-by-side 2-column grid on mobile */}
                  <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:flex sm:items-center sm:justify-between gap-2.5">
                    <Link
                      href={`/tenant/leases/${lease.id}`}
                      className="w-full sm:w-auto justify-center bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold shadow-xs transition-colors inline-flex items-center gap-2"
                    >
                      <span>💳</span>
                      <span>
                        {lease.balanceDue > 0
                          ? `Pay Balance (Ksh ${lease.balanceDue.toLocaleString()})`
                          : "Pay Rent & Utilities"}
                      </span>
                    </Link>

                    <ActionMenu
                      label="Manage Tenancy"
                      variant="secondary"
                      align="auto"
                      fullWidthMobile
                      items={[
                        {
                          label: "Water & Utility Meter",
                          href: `/tenant/leases/${lease.id}?tab=utilities`,
                          icon: "💧",
                          description: "View sub-meter readings & past bills",
                        },
                        {
                          label: "Request Maintenance",
                          href: `/tenant/leases/${lease.id}?tab=maintenance`,
                          icon: "🔧",
                          description: "Report plumbing, electrical, or unit issues",
                        },
                        {
                          label: "Contract & Lease Terms",
                          href: `/tenant/leases/${lease.id}?tab=terms`,
                          icon: "📄",
                          description: "View agreement dates & renewal info",
                        },
                      ]}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-10 px-4">
              <p className="text-slate-500 text-sm font-medium mb-3">
                You do not have any active leases yet.
              </p>
              <Link
                href="/"
                className="inline-block bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg text-xs font-bold"
              >
                Browse Homes
              </Link>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPACT TOUR REQUESTS */}
      {activeTab === "tours" && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-4 sm:px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${tours.length})` },
                  { id: "active", label: `Upcoming (${activeToursCount})` },
                  {
                    id: "past",
                    label: `Past (${tours.length - activeToursCount})`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTourFilter(pill.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                    tourFilter === pill.id
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <Link
              href="/"
              className="text-xs font-bold text-blue-600 hover:text-blue-700"
            >
              + Book New Tour
            </Link>
          </div>

          {filteredTours.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {filteredTours.map((tour) => (
                <div
                  key={tour.id}
                  className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between sm:justify-start gap-2">
                      <h3 className="font-bold text-slate-800 text-sm sm:text-base truncate">
                        {tour.propertyTitle}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                          tour.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : tour.status === "declined"
                            ? "bg-rose-100 text-rose-800"
                            : tour.status === "completed"
                            ? "bg-slate-200 text-slate-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {tour.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      📍 {tour.propertyLocation} • 📅{" "}
                      <span className="font-semibold text-slate-700">
                        {new Date(tour.tourDate).toLocaleDateString("en-GB")}
                      </span>
                    </p>
                  </div>

                  <div className="shrink-0">
                    <TourChatButton tour={tour} currentUserId={currentUserId} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-10 px-4">
              <p className="text-slate-500 text-sm font-medium mb-3">
                No tour requests in this filter.
              </p>
              <Link
                href="/"
                className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg text-xs font-bold"
              >
                Browse Available Properties
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}