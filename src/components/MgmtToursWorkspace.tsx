"use client";

import React, { useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import type { getLandlordTours } from "@/lib/actions/tours";
import TourActionButtons from "@/components/TourActionButtons";
import TourChatButton from "@/components/TourChatButton";

type LandlordTourItem = Awaited<ReturnType<typeof getLandlordTours>>[number];
type TourStatusFilter = "pending" | "approved" | "past" | "all";

const FILTER_PILL_SPRING = {
  type: "spring" as const,
  stiffness: 500,
  damping: 38,
  mass: 0.8,
};

export default function MgmtToursWorkspace({
  tours,
  currentUserId,
}: {
  tours: LandlordTourItem[];
  currentUserId: string;
}) {
  const pendingCount = tours.filter((t) => t.status === "pending").length;
  const approvedCount = tours.filter((t) => t.status === "approved").length;
  const pastCount = tours.filter(
    (t) => t.status === "completed" || t.status === "declined"
  ).length;

  const [filter, setFilter] = useState<TourStatusFilter>(
    pendingCount > 0 ? "pending" : "all"
  );
  const [search, setSearch] = useState("");

  const filteredTours = tours.filter((tour) => {
    const matchesStatus =
      filter === "pending"
        ? tour.status === "pending"
        : filter === "approved"
        ? tour.status === "approved"
        : filter === "past"
        ? tour.status === "completed" || tour.status === "declined"
        : true;

    if (!matchesStatus) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        tour.tenantName.toLowerCase().includes(q) ||
        tour.propertyTitle.toLowerCase().includes(q) ||
        (tour.buildingName || "").toLowerCase().includes(q) ||
        (tour.unitNumber || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const tabs: { id: TourStatusFilter; label: string; count: number }[] = [
    { id: "pending", label: "Pending", count: pendingCount },
    { id: "approved", label: "Approved", count: approvedCount },
    { id: "past", label: "Past", count: pastCount },
    { id: "all", label: "All", count: tours.length },
  ];

  return (
    <div>
      {/* Segmented Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-5">
        <LayoutGroup id="mgmt-tours-filters">
          <motion.div
            layoutScroll
            role="tablist"
            aria-label="Tour request status filters"
            className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs flex overflow-x-auto gap-1.5 no-scrollbar"
          >
            {tabs.map((tab) => {
              const isActive = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFilter(tab.id)}
                  className={`relative px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? "text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      aria-hidden="true"
                      layoutId="mgmt-tours-active-pill"
                      transition={FILTER_PILL_SPRING}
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
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </span>
                </button>
              );
            })}
          </motion.div>
        </LayoutGroup>

        {tours.length > 3 && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prospect, building, or door..."
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        )}
      </div>

      {/* Compact Tour Cards */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        {filteredTours.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {filteredTours.map((tour) => {
              const displayUnit = tour.buildingName
                ? `${tour.buildingName}${
                    tour.unitNumber ? ` • Door ${tour.unitNumber}` : ""
                  }`
                : tour.propertyTitle;

              return (
                <div
                  key={tour.id}
                  className="p-4 sm:px-6 sm:py-4 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                >
                  <div className="min-w-0 flex-grow">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                        {tour.tenantName}
                      </h3>
                      <span className="text-[11px] px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-100 rounded-full font-bold">
                        {tour.buildingName ? `🏢 ${displayUnit}` : displayUnit}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1.5">
                      <span>
                        📅{" "}
                        <strong className="text-slate-700">
                          {new Date(tour.tourDate).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </strong>
                      </span>

                      {tour.tenantPhone && (
                        <a
                          href={`tel:${tour.tenantPhone}`}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          📞 {tour.tenantPhone}
                        </a>
                      )}

                      {tour.tenantEmail && (
                        <span className="truncate">✉️ {tour.tenantEmail}</span>
                      )}
                    </div>

                    {tour.message && (
                      <p className="mt-2 text-xs italic text-slate-600 bg-slate-50 border-l-2 border-blue-400 px-2.5 py-1.5 rounded-r-md">
                        &ldquo;{tour.message}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                    <TourActionButtons
                      tourId={tour.id}
                      currentStatus={tour.status}
                      propertyId={tour.propertyId}
                      tenantName={tour.tenantName}
                      tenantEmail={tour.tenantEmail}
                      rentAmount={tour.pricePerMonth || 0}
                      category={tour.category || "Residential"}
                    />

                    <TourChatButton
                      tour={{
                        ...tour,
                        propertyTitle: displayUnit,
                      }}
                      currentUserId={currentUserId}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-10 px-4">
            <p className="text-slate-500 text-sm font-medium">
              No tour requests in this filter.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}