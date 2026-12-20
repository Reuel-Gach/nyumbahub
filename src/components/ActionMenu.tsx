"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, X } from "lucide-react";

export interface ActionMenuItem {
  label: string;
  href: string;
  icon?: string;
  description?: string;
}

const DESKTOP_MENU_SPRING = {
  type: "spring" as const,
  stiffness: 500,
  damping: 33,
  mass: 0.7,
};

const MOBILE_SHEET_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85,
};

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
  const prefersReducedMotion = useReducedMotion();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [originOffsetPx, setOriginOffsetPx] = useState(40);

  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const measureGeometry = useCallback(() => {
    if (typeof window === "undefined") return;
    const desktop = window.innerWidth >= 640;
    setIsDesktop(desktop);

    if (!desktop) return;
    const wrapper = menuRef.current;
    const button = triggerRef.current;
    if (!wrapper || !button) return;

    const wrapperRect = wrapper.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const buttonCenterX = buttonRect.left + buttonRect.width / 2;

    // sm:w-64 = 256px; clamp origin cleanly inside the panel width
    if (align === "left") {
      const fromLeft = Math.round(buttonCenterX - wrapperRect.left);
      setOriginOffsetPx(Math.max(16, Math.min(240, fromLeft)));
    } else {
      const fromRight = Math.round(wrapperRect.right - buttonCenterX);
      setOriginOffsetPx(Math.max(16, Math.min(240, fromRight)));
    }
  }, [align]);

  const handleToggle = () => {
    if (!open) {
      measureGeometry();
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    measureGeometry();

    function handleOutsidePointer(e: PointerEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.defaultPrevented) {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleResize() {
      measureGeometry();
    }

    document.addEventListener("pointerdown", handleOutsidePointer);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleResize);

    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleResize);
    };
  }, [open, measureGeometry]);

  // Lock background page scroll on mobile while the bottom sheet is open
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

  const panelTransformOrigin = isDesktop
    ? align === "left"
      ? `${originOffsetPx}px 0px`
      : `calc(100% - ${originOffsetPx}px) 0px`
    : "center bottom";

  return (
    <div
      ref={menuRef}
      className={`relative inline-block text-left ${
        fullWidthMobile ? "w-full sm:w-auto" : ""
      }`}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-controls={menuId}
        className={`px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-bold border shadow-xs transition-colors inline-flex items-center justify-between sm:justify-center gap-2 ${
          fullWidthMobile ? "w-full sm:w-auto" : ""
        } ${buttonStyles}`}
      >
        <span className="truncate">{label}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <React.Fragment key="action-menu-overlay">
            {/* Mobile Dimmed Backdrop */}
            <motion.div
              key="action-menu-backdrop"
              onClick={() => setOpen(false)}
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.1 : 0.18 }}
              className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] z-40 sm:hidden"
            />

            {/* Mobile: viewport-fitted bottom sheet; Desktop: origin-aware anchored dropdown.
                transitionEnd clears CSS transform once open so child fixed-position modals cover the full viewport. */}
            <motion.div
              key="action-menu-panel"
              id={menuId}
              aria-label={label}
              style={{ transformOrigin: panelTransformOrigin }}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : isDesktop
                  ? { opacity: 0, scale: 0.92, y: -6 }
                  : { opacity: 0, y: 28 }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : isDesktop
                  ? {
                      opacity: 1,
                      scale: 1,
                      y: 0,
                      transitionEnd: { transform: "none" },
                    }
                  : {
                      opacity: 1,
                      y: 0,
                      transitionEnd: { transform: "none" },
                    }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0, transition: { duration: 0.1 } }
                  : isDesktop
                  ? {
                      opacity: 0,
                      scale: 0.95,
                      y: -4,
                      transition: { duration: 0.13, ease: "easeIn" },
                    }
                  : {
                      opacity: 0,
                      y: 24,
                      transition: { duration: 0.16, ease: "easeIn" },
                    }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0.12 }
                  : isDesktop
                  ? DESKTOP_MENU_SPRING
                  : MOBILE_SHEET_SPRING
              }
              className={`fixed inset-x-3 bottom-3 max-h-[82dvh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl ring-1 ring-black/5 z-50 sm:absolute sm:inset-auto sm:bottom-auto sm:top-full ${desktopAlignmentClasses} sm:mt-2 sm:w-64 sm:max-h-none sm:overflow-visible sm:rounded-xl sm:shadow-xl`}
            >
              {/* Mobile Sheet Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/80 rounded-t-2xl sm:hidden">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  {label}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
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
                    className={`${
                      items.length > 0
                        ? "pt-1.5 mt-1.5 border-t border-slate-100"
                        : ""
                    } flex flex-col gap-1.5 p-1 [&_button]:w-full [&_button]:justify-start [&_button]:text-left [&_button]:px-3 [&_button]:py-3 sm:[&_button]:py-2.5 [&_button]:text-sm sm:[&_button]:text-xs [&_button]:rounded-xl sm:[&_button]:rounded-lg`}
                  >
                    {children}
                  </div>
                )}
              </div>
            </motion.div>
          </React.Fragment>
        )}
      </AnimatePresence>
    </div>
  );
}