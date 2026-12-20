"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion } from "motion/react";
import { Loader2 } from "lucide-react";

export type HoldToConfirmVariant =
  | "danger"
  | "dangerOutline"
  | "emerald"
  | "slate";

export interface HoldToConfirmButtonProps {
  onConfirm: () => void | Promise<void>;
  canStart?: () => boolean;
  holdDurationMs?: number;
  idleLabel: React.ReactNode;
  holdingLabel?: React.ReactNode;
  tapHintLabel?: React.ReactNode;
  loadingLabel?: React.ReactNode;
  isLoading?: boolean;
  disabled?: boolean;
  variant?: HoldToConfirmVariant;
  size?: "sm" | "md";
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
}

const VARIANT_STYLES: Record<
  HoldToConfirmVariant,
  {
    base: string;
    fill: string;
    bar: string;
  }
> = {
  danger: {
    base: "bg-red-500 hover:bg-red-600 text-white shadow-sm focus-visible:ring-red-500",
    fill: "bg-red-800/75",
    bar: "bg-white/85",
  },
  dangerOutline: {
    base: "bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 focus-visible:ring-rose-500",
    fill: "bg-rose-100",
    bar: "bg-rose-600",
  },
  emerald: {
    base: "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border border-emerald-200 focus-visible:ring-emerald-500",
    fill: "bg-emerald-300/80",
    bar: "bg-emerald-700",
  },
  slate: {
    base: "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 focus-visible:ring-slate-500",
    fill: "bg-slate-200/90",
    bar: "bg-slate-700",
  },
};

const SIZE_CLASSES: Record<
  NonNullable<HoldToConfirmButtonProps["size"]>,
  string
> = {
  sm: "px-3.5 py-1.5 text-xs sm:text-sm rounded-lg min-h-[36px]",
  md: "px-4 py-3 text-sm rounded-xl min-h-[46px]",
};

const MOVE_CANCEL_THRESHOLD_PX = 10;
const SHORT_TAP_THRESHOLD_MS = 350;

export default function HoldToConfirmButton({
  onConfirm,
  canStart,
  holdDurationMs = 1200,
  idleLabel,
  holdingLabel = "Keep holding...",
  tapHintLabel = "Hold 1.2s",
  loadingLabel = "Processing...",
  isLoading = false,
  disabled = false,
  variant = "danger",
  size = "sm",
  fullWidth = false,
  className = "",
  ariaLabel,
}: HoldToConfirmButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const progress = useMotionValue(0);

  const [isHolding, setIsHolding] = useState(false);
  const [showTapHint, setShowTapHint] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const phaseRef = useRef<"idle" | "holding" | "rewinding">("idle");
  const rafRef = useRef<number | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStartTimeRef = useRef(0);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const completedThisPressRef = useRef(false);
  const onConfirmRef = useRef(onConfirm);
  const canStartRef = useRef(canStart);
  const windowListenersRef = useRef<{
    move: (e: PointerEvent) => void;
    up: (e: PointerEvent) => void;
    cancel: (e: PointerEvent) => void;
  } | null>(null);

  onConfirmRef.current = onConfirm;
  canStartRef.current = canStart;

  const isDisabled = disabled || isLoading;
  const styles = VARIANT_STYLES[variant];

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const detachWindowListeners = useCallback(() => {
    const listeners = windowListenersRef.current;
    if (!listeners) return;
    window.removeEventListener("pointermove", listeners.move);
    window.removeEventListener("pointerup", listeners.up);
    window.removeEventListener("pointercancel", listeners.cancel);
    windowListenersRef.current = null;
  }, []);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const triggerTapHint = useCallback(() => {
    clearHintTimer();
    setShowTapHint(true);
    setAnnouncement("Press and hold to confirm.");
    hintTimerRef.current = setTimeout(() => {
      setShowTapHint(false);
    }, 1300);
  }, [clearHintTimer]);

  const cancelHold = useCallback(
    (allowHint: boolean) => {
      const wasHolding = phaseRef.current === "holding";
      const elapsed = wasHolding
        ? performance.now() - holdStartTimeRef.current
        : 0;

      stopRaf();
      detachWindowListeners();
      activePointerIdRef.current = null;
      startPointRef.current = null;
      setIsHolding(false);

      if (wasHolding && allowHint && elapsed < SHORT_TAP_THRESHOLD_MS) {
        triggerTapHint();
      } else if (wasHolding) {
        setAnnouncement("Cancelled.");
      }

      const startProgress = progress.get();
      if (startProgress <= 0 || prefersReducedMotion) {
        progress.set(0);
        phaseRef.current = "idle";
        return;
      }

      phaseRef.current = "rewinding";
      const rewindDuration = Math.max(120, 260 * startProgress);
      const rewindStart = performance.now();

      const stepRewind = (now: number) => {
        const t = Math.min(1, (now - rewindStart) / rewindDuration);
        const eased = 1 - Math.pow(1 - t, 3);
        progress.set(startProgress * (1 - eased));

        if (t < 1) {
          rafRef.current = requestAnimationFrame(stepRewind);
        } else {
          progress.set(0);
          rafRef.current = null;
          phaseRef.current = "idle";
        }
      };

      rafRef.current = requestAnimationFrame(stepRewind);
    },
    [
      detachWindowListeners,
      prefersReducedMotion,
      progress,
      stopRaf,
      triggerTapHint,
    ]
  );

  const beginHold = useCallback(
    (source: "pointer" | "keyboard") => {
      if (isDisabled || phaseRef.current === "holding") return;
      if (canStartRef.current && !canStartRef.current()) return;

      stopRaf();
      clearHintTimer();
      setShowTapHint(false);
      completedThisPressRef.current = false;

      // Always start fresh from 0 so rapid tapping never accumulates progress
      progress.set(0);
      phaseRef.current = "holding";
      holdStartTimeRef.current = performance.now();
      setIsHolding(true);
      setAnnouncement("Holding to confirm.");

      if (source === "pointer") {
        detachWindowListeners();

        const handleMove = (e: PointerEvent) => {
          if (
            activePointerIdRef.current !== null &&
            e.pointerId !== activePointerIdRef.current
          ) {
            return;
          }
          const origin = startPointRef.current;
          if (!origin) return;
          const dist = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
          if (dist > MOVE_CANCEL_THRESHOLD_PX) {
            cancelHold(false);
          }
        };

        const handleUp = (e: PointerEvent) => {
          if (
            activePointerIdRef.current !== null &&
            e.pointerId !== activePointerIdRef.current
          ) {
            return;
          }
          cancelHold(true);
        };

        const handleCancel = (e: PointerEvent) => {
          if (
            activePointerIdRef.current !== null &&
            e.pointerId !== activePointerIdRef.current
          ) {
            return;
          }
          cancelHold(false);
        };

        windowListenersRef.current = {
          move: handleMove,
          up: handleUp,
          cancel: handleCancel,
        };
        window.addEventListener("pointermove", handleMove, { passive: true });
        window.addEventListener("pointerup", handleUp);
        window.addEventListener("pointercancel", handleCancel);
      }

      const tick = (now: number) => {
        if (phaseRef.current !== "holding") return;
        const elapsed = now - holdStartTimeRef.current;
        const ratio = Math.min(1, elapsed / holdDurationMs);
        progress.set(ratio);

        if (ratio >= 1) {
          stopRaf();
          detachWindowListeners();
          activePointerIdRef.current = null;
          startPointRef.current = null;
          phaseRef.current = "idle";
          completedThisPressRef.current = true;
          setIsHolding(false);
          setAnnouncement("Confirmed.");
          progress.set(0);
          onConfirmRef.current();
          return;
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [
      cancelHold,
      clearHintTimer,
      detachWindowListeners,
      holdDurationMs,
      isDisabled,
      progress,
      stopRaf,
    ]
  );

  useEffect(() => {
    return () => {
      stopRaf();
      detachWindowListeners();
      clearHintTimer();
    };
  }, [clearHintTimer, detachWindowListeners, stopRaf]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isDisabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    activePointerIdRef.current = e.pointerId;
    startPointRef.current = { x: e.clientX, y: e.clientY };
    beginHold("pointer");
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && phaseRef.current === "holding") {
      cancelHold(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape" && phaseRef.current === "holding") {
      e.preventDefault();
      e.stopPropagation();
      cancelHold(false);
      return;
    }

    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (e.repeat || isDisabled) return;
      beginHold("keyboard");
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (phaseRef.current === "holding") {
        cancelHold(!completedThisPressRef.current);
      }
      completedThisPressRef.current = false;
    }
  };

  const handleBlur = () => {
    if (phaseRef.current === "holding") {
      cancelHold(false);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (phaseRef.current === "holding") {
      e.preventDefault();
    }
  };

  const showHolding = !isLoading && isHolding;
  const showHint = !isLoading && !isHolding && showTapHint;
  const showIdle = !isLoading && !isHolding && !showTapHint;

  return (
    <motion.button
      type="button"
      disabled={isDisabled}
      aria-label={ariaLabel}
      aria-busy={isLoading}
      onPointerDown={handlePointerDown}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={handleBlur}
      onContextMenu={handleContextMenu}
      animate={
        isHolding && !prefersReducedMotion ? { scale: 0.97 } : { scale: 1 }
      }
      transition={{ duration: 0.14, ease: "easeOut" }}
      style={{ WebkitTouchCallout: "none" }}
      className={`relative overflow-hidden select-none touch-pan-y inline-flex items-center justify-center font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
        fullWidth ? "w-full" : ""
      } ${SIZE_CLASSES[size]} ${styles.base} ${
        isDisabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
      } ${className}`}
    >
      {/* Screen-reader live state announcement */}
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>

      {/* GPU-composited progress sweep fill */}
      <motion.span
        aria-hidden="true"
        style={{ scaleX: progress, transformOrigin: "left center" }}
        className={`pointer-events-none absolute inset-0 ${styles.fill}`}
      />

      {/* Crisp bottom progress runner */}
      <motion.span
        aria-hidden="true"
        style={{ scaleX: progress, transformOrigin: "left center" }}
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[3px] ${styles.bar}`}
      />

      {/* Zero-shift CSS grid label stack */}
      <span className="relative z-10 grid place-items-center whitespace-nowrap">
        <span
          className={`col-start-1 row-start-1 transition-opacity duration-150 ${
            showIdle ? "opacity-100" : "opacity-0 invisible"
          }`}
        >
          {idleLabel}
        </span>
        <span
          className={`col-start-1 row-start-1 transition-opacity duration-150 ${
            showHolding ? "opacity-100" : "opacity-0 invisible"
          }`}
        >
          {holdingLabel}
        </span>
        <span
          className={`col-start-1 row-start-1 transition-opacity duration-150 ${
            showHint ? "opacity-100" : "opacity-0 invisible"
          }`}
        >
          {tapHintLabel}
        </span>
        <span
          className={`col-start-1 row-start-1 inline-flex items-center gap-1.5 transition-opacity duration-150 ${
            isLoading ? "opacity-100" : "opacity-0 invisible"
          }`}
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{loadingLabel}</span>
        </span>
      </span>
    </motion.button>
  );
}