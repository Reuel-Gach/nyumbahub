"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";

export interface ActionMenuItem {
  label: string;
  href: string;
  icon?: string;
  description?: string;
}

export default function ActionMenu({
  label = "Actions",
  variant = "secondary",
  items = [],
  children,
}: {
  label?: string;
  variant?: "primary" | "secondary" | "dark";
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

  const buttonStyles =
    variant === "primary"
      ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
      : variant === "dark"
      ? "bg-slate-900 hover:bg-slate-800 text-white border-slate-900"
      : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200";

  return (
    <div ref={menuRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`px-4 py-2.5 rounded-lg text-sm font-bold border shadow-xs transition-colors inline-flex items-center gap-2 ${buttonStyles}`}
      >
        <span>{label}</span>
        <svg
          className={`w-4 h-4 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown Panel (CSS-toggled so child modal triggers stay mounted) */}
      <div
        className={`absolute right-0 mt-2 w-64 origin-top-right rounded-xl bg-white border border-slate-200 shadow-lg ring-1 ring-black/5 z-40 transition-all duration-150 ${
          open
            ? "opacity-100 scale-100 pointer-events-auto"
            : "opacity-0 scale-95 pointer-events-none"
        }`}
      >
        <div className="p-1.5 space-y-1">
          {items.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              onClick={() => setOpen(false)}
              className="flex items-start gap-2.5 px-3 py-2.5 rounded-lg hover:bg-slate-50 transition-colors group"
            >
              {item.icon && (
                <span className="text-base leading-none mt-0.5">{item.icon}</span>
              )}
              <div>
                <p className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">
                  {item.label}
                </p>
                {item.description && (
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {item.description}
                  </p>
                )}
              </div>
            </Link>
          ))}

          {children && (
            <div className="pt-1 mt-1 border-t border-slate-100 flex flex-col gap-1.5 px-1.5 pb-1">
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}