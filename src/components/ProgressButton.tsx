"use client";

import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Loader2 } from "lucide-react";

export type ProgressButtonStatus = "idle" | "loading" | "success" | "error";

export interface ProgressButtonProps {
  status: ProgressButtonStatus;
  idleLabel: React.ReactNode;
  loadingLabel?: React.ReactNode;
  successLabel?: React.ReactNode;
  errorLabel?: React.ReactNode;
  variant?: "primary" | "emerald" | "dark";
  size?: "sm" | "md";
  fullWidth?: boolean;
  disabled?: boolean;
  type?: "submit" | "button" | "reset";
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  ariaLabel?: string;
  className?: string;
}

const VARIANT_CLASSES: Record<
  NonNullable<ProgressButtonProps["variant"]>,
  string
> = {
  primary: "bg-blue-600 hover:bg-blue-700 text-white focus-visible:ring-blue-500",
  emerald:
    "bg-emerald-600 hover:bg-emerald-700 text-white focus-visible:ring-emerald-500",
  dark: "bg-slate-900 hover:bg-slate-800 text-white focus-visible:ring-slate-500",
};

const SIZE_CLASSES: Record<
  NonNullable<ProgressButtonProps["size"]>,
  string
> = {
  sm: "py-2 px-3.5 text-xs sm:text-sm rounded-lg min-h-[38px]",
  md: "py-2.5 px-4 text-xs sm:text-sm rounded-xl min-h-[42px]",
};

export default function ProgressButton({
  status,
  idleLabel,
  loadingLabel = "Processing...",
  successLabel = "Done",
  errorLabel = "Try again",
  variant = "primary",
  size = "md",
  fullWidth = true,
  disabled = false,
  type = "submit",
  onClick,
  ariaLabel,
  className = "",
}: ProgressButtonProps) {
  const isLocked = status === "loading" || status === "success";
  const isDisabled = disabled || isLocked;
  const showMutedDisabled = disabled && status === "idle";

  const baseTone = showMutedDisabled
    ? "bg-slate-400 text-white cursor-not-allowed"
    : status === "loading"
    ? `${VARIANT_CLASSES[variant]} cursor-wait`
    : status === "success"
    ? "bg-emerald-600 text-white cursor-default"
    : status === "error"
    ? "bg-rose-600 text-white cursor-pointer"
    : VARIANT_CLASSES[variant];

  const announcement =
    status === "loading"
      ? typeof loadingLabel === "string"
        ? loadingLabel
        : "Loading"
      : status === "success"
      ? typeof successLabel === "string"
        ? successLabel
        : "Success"
      : status === "error"
      ? typeof errorLabel === "string"
        ? errorLabel
        : "Error"
      : "";

  return (
    <motion.button
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-busy={status === "loading"}
      initial={false}
      animate={
        status === "error"
          ? { x: [0, -7, 7, -5, 5, -2, 2, 0] }
          : { x: 0 }
      }
      transition={
        status === "error"
          ? { duration: 0.42, ease: "easeInOut" }
          : { duration: 0.15 }
      }
      whileTap={!isDisabled ? { scale: 0.985 } : undefined}
      className={`relative overflow-hidden inline-flex items-center justify-center font-bold shadow-sm transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
        fullWidth ? "w-full" : ""
      } ${SIZE_CLASSES[size]} ${baseTone} ${className}`}
    >
      {/* Screen-reader live state announcement */}
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>

      {/* Success radial fill wipe (GPU clip-path) */}
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{
          clipPath:
            status === "success"
              ? "circle(150% at 50% 50%)"
              : "circle(0% at 50% 50%)",
          opacity: status === "success" ? 1 : 0,
        }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-0 bg-emerald-600"
      />

      {/* Error wash overlay (GPU opacity) */}
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ opacity: status === "error" ? 1 : 0 }}
        transition={{ duration: 0.2 }}
        className="pointer-events-none absolute inset-0 bg-rose-600"
      />

      {/* Bottom indeterminate progress runner while loading (GPU transform) */}
      <AnimatePresence>
        {status === "loading" && (
          <motion.span
            key="progress-runner"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-white/25 overflow-hidden"
          >
            <motion.span
              initial={{ x: "-100%" }}
              animate={{ x: "200%" }}
              transition={{
                repeat: Infinity,
                duration: 1.05,
                ease: "easeInOut",
              }}
              className="block h-full w-1/2 bg-white/90 rounded-full"
            />
          </motion.span>
        )}
      </AnimatePresence>

      {/* Foreground morphing state label & icon */}
      <span className="relative z-10 inline-flex items-center justify-center gap-2 whitespace-nowrap">
        <AnimatePresence mode="wait" initial={false}>
          {status === "loading" && (
            <motion.span
              key="loading"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.14 }}
              className="inline-flex items-center gap-2"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{loadingLabel}</span>
            </motion.span>
          )}

          {status === "success" && (
            <motion.span
              key="success"
              initial={{ opacity: 0, scale: 0.78 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.88 }}
              transition={{ type: "spring", stiffness: 520, damping: 26 }}
              className="inline-flex items-center gap-1.5"
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <motion.path
                  d="M5 13l4 4L19 7"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    duration: 0.28,
                    ease: [0.22, 1, 0.36, 1],
                    delay: 0.04,
                  }}
                />
              </svg>
              <span>{successLabel}</span>
            </motion.span>
          )}

          {status === "error" && (
            <motion.span
              key="error"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="inline-flex items-center gap-1.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorLabel}</span>
            </motion.span>
          )}

          {status === "idle" && (
            <motion.span
              key="idle"
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 5 }}
              transition={{ duration: 0.14 }}
              className="inline-flex items-center gap-1.5"
            >
              {idleLabel}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </motion.button>
  );
}