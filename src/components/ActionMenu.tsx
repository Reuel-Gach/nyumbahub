"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { ChevronDown, X } from "lucide-react";

export interface ActionMenuItem {
  label: string;
  href: string;
  icon?: string;
  description?: string;
}

export default function ActionMenu({
  label = "Actions",
  variant = "secondary",
  align = "auto",
  fullWidthMobile = false,
  items = [],
  children,
}: {
  label?: string;
  variant?: "primary" | "secondary" | "dark";
  align?: "auto" | "left" | "right";
  fullWidthMobile?: boolean;
  items?: ActionMenuItem[];
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Lock background page scroll on mobile while sheet is open
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    if (window.innerWidth >= 640) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const buttonStyles =
    variant === "primary"
      ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
      : variant === "dark"
      ? "bg-slate-900 hover:bg-slate-800 text-white border-slate-900"
      : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200";

  const desktopAlignmentClasses =
    align === "left"
      ? "sm:left-0 sm:right-auto"
      : "sm:right-0 sm:left-auto";

  return (
    <div
      ref={menuRef}
      className={`relative inline-block text-left ${
        fullWidthMobile ? "w-full sm:w-auto" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-bold border shadow-xs transition-colors inline-flex items-center justify-between sm:justify-center gap-2 ${
          fullWidthMobile ? "w-full sm:w-auto" : ""
        } ${buttonStyles}`}
      >
        <span className="truncate">{label}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Mobile Dimmed Backdrop */}
      {open && (
        <div
          onClick={() => setOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] z-40 sm:hidden"
        />
      )}

      {/* Viewport-fitted bottom sheet on mobile; anchored dropdown on desktop.
          No CSS transform is used so child fixed-position modals cover the full screen. */}
      <div
        onClick={(e) => {
          // Close menu if a child action button inside the menu is clicked
          const target = e.target as HTMLElement;
          if (target.closest("button[data-close-menu='true']")) {
            setOpen(false);
          }
        }}
        className={`fixed inset-x-3 bottom-3 max-h-[82dvh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl ring-1 ring-black/5 z-50 sm:inset-auto sm:bottom-auto sm:top-full ${desktopAlignmentClasses} sm:mt-2 sm:w-64 sm:max-h-none sm:overflow-visible sm:rounded-xl sm:shadow-xl transition-opacity duration-150 ${
          open
            ? "opacity-100 visible pointer-events-auto"
            : "opacity-0 invisible pointer-events-none"
        }`}
      >
        {/* Mobile Sheet Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/80 rounded-t-2xl sm:hidden">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            {label}
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2 sm:p-1.5 space-y-1">
          {items.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              onClick={() => setOpen(false)}
              className="flex items-start gap-3 sm:gap-2.5 px-3 py-3 sm:py-2.5 rounded-xl sm:rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors group"
            >
              {item.icon && (
                <span className="text-lg sm:text-base leading-none mt-0.5 shrink-0">
                  {item.icon}
                </span>
              )}
              <div className="min-w-0 flex-grow">
                <p className="text-sm sm:text-xs font-bold text-slate-800 group-hover:text-emerald-700 leading-snug">
                  {item.label}
                </p>
                {item.description && (
                  <p className="text-xs sm:text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {item.description}
                  </p>
                )}
              </div>
            </Link>
          ))}

          {children && (
            <div
              onClick={() => setOpen(false)}
              className={`${
                items.length > 0 ? "pt-1.5 mt-1.5 border-t border-slate-100" : ""
              } flex flex-col gap-1.5 p-1 [&_button]:w-full [&_button]:justify-start [&_button]:text-left [&_button]:px-3 [&_button]:py-3 sm:[&_button]:py-2.5 [&_button]:text-sm sm:[&_button]:text-xs [&_button]:rounded-xl sm:[&_button]:rounded-lg`}
            >
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}