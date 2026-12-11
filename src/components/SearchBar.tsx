"use client";

import React, { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck } from "lucide-react";

const CATEGORIES = [
  { label: "All", value: "" },
  { label: "Residential", value: "Residential" },
  { label: "Commercial", value: "Commercial" },
  { label: "Land", value: "Land" },
];

export default function SearchBar({
  showVerifiedFilter = false,
}: {
  showVerifiedFilter?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(searchParams.get("query") || "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [verifiedOnly, setVerifiedOnly] = useState(
    searchParams.get("verified") === "true"
  );
  const [showFilters, setShowFilters] = useState(
    Boolean(searchParams.get("maxPrice"))
  );

  const pushSearch = (
    nextQuery: string,
    nextCategory: string,
    nextMaxPrice: string,
    nextVerified: boolean
  ) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("query", nextQuery.trim());
    if (nextCategory) params.set("category", nextCategory);
    if (nextMaxPrice) params.set("maxPrice", nextMaxPrice);
    if (nextVerified) params.set("verified", "true");

    const qs = params.toString();
    router.push(qs ? `/?${qs}` : "/");
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    pushSearch(query, category, maxPrice, verifiedOnly);
  };

  const handleCategorySelect = (nextCat: string) => {
    setCategory(nextCat);
    pushSearch(query, nextCat, maxPrice, verifiedOnly);
  };

  const handleToggleVerified = () => {
    const next = !verifiedOnly;
    setVerifiedOnly(next);
    pushSearch(query, category, maxPrice, next);
  };

  const handleClear = () => {
    setQuery("");
    setMaxPrice("");
    setCategory("");
    setVerifiedOnly(false);
    setShowFilters(false);
    router.push("/");
  };

  const hasActiveFilters = Boolean(
    query || maxPrice || category || verifiedOnly
  );

  return (
    <div className="space-y-2.5">
      {/* Primary Single-Row Search Bar */}
      <form
        onSubmit={handleSearch}
        className="bg-white p-2 rounded-xl shadow-xs border border-slate-200 flex items-center gap-2"
      >
        <div className="relative flex-1 min-w-0">
          <svg
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            placeholder="Location or keyword (e.g. Ruiru, 2-Bedroom)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((prev) => !prev)}
          className={`px-3 py-2 rounded-lg border text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-1.5 shrink-0 ${
            showFilters || maxPrice
              ? "bg-blue-50 border-blue-200 text-blue-700"
              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <span>Budget</span>
          {maxPrice && (
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
          )}
        </button>

        <button
          type="submit"
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-lg shadow-xs transition-colors shrink-0"
        >
          Search
        </button>
      </form>

      {/* Collapsible Max Budget Drawer */}
      {showFilters && (
        <form
          onSubmit={handleSearch}
          className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <label className="text-xs font-bold text-slate-600 whitespace-nowrap">
              Max Rent (Ksh):
            </label>
            <input
              type="number"
              min={0}
              step={500}
              placeholder="e.g. 25000"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="w-full max-w-[180px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                Reset All
              </button>
            )}
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg"
            >
              Apply
            </button>
          </div>
        </form>
      )}

      {/* One-Tap Horizontal Category & Conditional Verified Pills */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {(showVerifiedFilter || verifiedOnly) && (
            <button
              type="button"
              onClick={handleToggleVerified}
              aria-pressed={verifiedOnly}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border inline-flex items-center gap-1.5 ${
                verifiedOnly
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                  : "bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              }`}
            >
              <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Verified Only</span>
            </button>
          )}

          {CATEGORIES.map((item) => {
            const isActive = category === item.value;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleCategorySelect(item.value)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border ${
                  isActive
                    ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {hasActiveFilters && !showFilters && (
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-bold text-slate-500 hover:text-rose-600 whitespace-nowrap shrink-0"
          >
            Clear &times;
          </button>
        )}
      </div>
    </div>
  );
}