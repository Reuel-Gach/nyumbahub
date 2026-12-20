"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

const CATEGORIES = [
  { label: "All", value: "" },
  { label: "Residential", value: "Residential" },
  { label: "Commercial", value: "Commercial" },
  { label: "Land", value: "Land" },
];

const POPOVER_OPEN_SPRING = {
  type: "spring" as const,
  stiffness: 480,
  damping: 32,
  mass: 0.7,
};

export default function SearchBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const [query, setQuery] = useState(searchParams.get("query") || "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [showFilters, setShowFilters] = useState(false);
  const [originRightPx, setOriginRightPx] = useState(128);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const budgetButtonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLFormElement>(null);
  const maxPriceInputRef = useRef<HTMLInputElement>(null);

  const urlQuery = searchParams.get("query") || "";
  const urlMaxPrice = searchParams.get("maxPrice") || "";
  const urlCategory = searchParams.get("category") || "";

  useEffect(() => {
    setQuery(urlQuery);
    setMaxPrice(urlMaxPrice);
    setCategory(urlCategory);
  }, [urlQuery, urlMaxPrice, urlCategory]);

  const measureOrigin = useCallback(() => {
    const wrapper = wrapperRef.current;
    const button = budgetButtonRef.current;
    if (!wrapper || !button) return;

    const wrapperRect = wrapper.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const buttonCenterX = buttonRect.left + buttonRect.width / 2;
    const fromRight = Math.round(wrapperRect.right - buttonCenterX);
    setOriginRightPx(Math.max(20, fromRight));
  }, []);

  const pushSearch = (
    nextQuery: string,
    nextCategory: string,
    nextMaxPrice: string
  ) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("query", nextQuery.trim());
    if (nextCategory) params.set("category", nextCategory);
    if (nextMaxPrice) params.set("maxPrice", nextMaxPrice);

    const qs = params.toString();
    router.push(qs ? `/?${qs}` : "/");
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setShowFilters(false);
    pushSearch(query, category, maxPrice);
  };

  const handleCategorySelect = (nextCat: string) => {
    setCategory(nextCat);
    setShowFilters(false);
    pushSearch(query, nextCat, maxPrice);
  };

  const handleClear = () => {
    setQuery("");
    setMaxPrice("");
    setCategory("");
    setShowFilters(false);
    router.push("/");
  };

  const handleToggleBudget = () => {
    if (!showFilters) {
      measureOrigin();
      setShowFilters(true);
    } else {
      setShowFilters(false);
    }
  };

  useEffect(() => {
    if (!showFilters) return;

    measureOrigin();

    const focusTimer = window.setTimeout(() => {
      maxPriceInputRef.current?.focus({ preventScroll: true });
    }, 30);

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        budgetButtonRef.current?.contains(target)
      ) {
        return;
      }
      setShowFilters(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setShowFilters(false);
        budgetButtonRef.current?.focus();
      }
    };

    const handleResize = () => measureOrigin();

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [showFilters, measureOrigin]);

  const hasActiveFilters = Boolean(query || maxPrice || category);
  const parsedMaxPrice = Number(maxPrice);
  const formattedMaxPrice =
    maxPrice && Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0
      ? `≤ Ksh ${parsedMaxPrice.toLocaleString()}`
      : null;

  return (
    <div className="space-y-2.5">
      {/* Relative anchor shared by the search bar and floating budget popover */}
      <div ref={wrapperRef} className="relative">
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
            ref={budgetButtonRef}
            type="button"
            aria-expanded={showFilters}
            aria-controls="budget-filter-popover"
            onClick={handleToggleBudget}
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

        {/* Origin-Aware Floating Max Budget Popover */}
        <AnimatePresence>
          {showFilters && (
            <motion.form
              ref={popoverRef}
              id="budget-filter-popover"
              role="dialog"
              aria-label="Filter by maximum monthly rent"
              onSubmit={handleSearch}
              style={{ transformOrigin: `calc(100% - ${originRightPx}px) 0px` }}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.92, y: -8 }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, y: 0 }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0, transition: { duration: 0.1 } }
                  : {
                      opacity: 0,
                      scale: 0.94,
                      y: -6,
                      transition: { duration: 0.14, ease: "easeIn" },
                    }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0.12 }
                  : POPOVER_OPEN_SPRING
              }
              className="absolute left-0 right-0 sm:left-auto sm:right-0 sm:w-80 top-full mt-2 z-30 bg-white p-3.5 rounded-xl border border-slate-200 shadow-lg space-y-3"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="max-rent-input"
                  className="block text-xs font-bold text-slate-700"
                >
                  Max Rent (Ksh / month)
                </label>
                <input
                  ref={maxPriceInputRef}
                  id="max-rent-input"
                  type="number"
                  min={0}
                  step={500}
                  placeholder="e.g. 25000"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-colors"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:text-rose-600 transition-colors"
                  >
                    Reset All
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowFilters(false);
                      budgetButtonRef.current?.focus();
                    }}
                    className="px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
                  >
                    Close
                  </button>
                )}

                <button
                  type="submit"
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors"
                >
                  Apply
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      {/* One-Tap Horizontal Category Pills + Active Budget Chip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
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

          {formattedMaxPrice && (
            <button
              type="button"
              onClick={handleToggleBudget}
              className="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 transition-colors"
            >
              {formattedMaxPrice}
            </button>
          )}
        </div>

        {hasActiveFilters && (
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