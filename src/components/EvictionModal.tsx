"use client";

import React, { useEffect, useState } from "react";
import { issueEviction, finalizeLease } from "@/lib/actions/landlordActions";
import { offerEarlyTermination } from "@/lib/actions/leaseActions";
import HoldToConfirmButton from "./HoldToConfirmButton";

interface EvictionModalProps {
  leaseId: string;
  tenantName: string;
  currentStatus: string;
}

export default function EvictionModal({
  leaseId,
  tenantName,
  currentStatus,
}: EvictionModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, loading]);

  const validateReason = () => {
    if (reason.trim().length < 10) {
      setError("Please provide a detailed reason (minimum 10 characters).");
      return false;
    }
    setError("");
    return true;
  };

  const confirmEviction = async () => {
    if (!validateReason()) return;

    setLoading(true);
    setError("");

    try {
      const result = await issueEviction(leaseId, reason);
      if (result.success) {
        setIsOpen(false);
        setReason("");
      } else {
        setError(result.error || "Something went wrong.");
      }
    } catch (err) {
      console.error("Issue eviction error:", err);
      setError("Failed to issue eviction notice. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleFinalize = async () => {
    setLoading(true);
    try {
      await finalizeLease(leaseId);
    } catch (err) {
      console.error("Finalize lease error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleOfferEarlyEnd = async () => {
    setLoading(true);
    try {
      await offerEarlyTermination(leaseId);
    } catch (err) {
      console.error("Early termination offer error:", err);
    } finally {
      setLoading(false);
    }
  };

  // SCENARIO 1: Lease is already pending move-out or eviction
  if (
    currentStatus === "move_out_pending" ||
    currentStatus === "eviction_notice"
  ) {
    return (
      <HoldToConfirmButton
        onConfirm={handleFinalize}
        isLoading={loading}
        variant="emerald"
        size="sm"
        idleLabel="Hold to Finalize"
        holdingLabel="Keep holding..."
        tapHintLabel="Hold 1.2s"
        loadingLabel="Processing..."
        ariaLabel={`Hold for 1.2 seconds, or hold Space or Enter, to finalize move-out for ${tenantName}`}
      />
    );
  }

  // SCENARIO 1.5: Landlord offered early termination and is waiting for tenant
  if (currentStatus === "early_termination_offered") {
    return (
      <span className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg text-sm font-bold border border-blue-200 flex items-center gap-2">
        <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          ></circle>
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          ></path>
        </svg>
        Waiting for Tenant
      </span>
    );
  }

  // SCENARIO 2: Lease is active. Landlord can Evict OR Offer to mutually end.
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Mutual Agreement Button */}
      <HoldToConfirmButton
        onConfirm={handleOfferEarlyEnd}
        isLoading={loading}
        variant="slate"
        size="sm"
        idleLabel="Offer Early End"
        holdingLabel="Keep holding..."
        tapHintLabel="Hold 1.2s"
        loadingLabel="Sending..."
        ariaLabel={`Hold for 1.2 seconds, or hold Space or Enter, to offer ${tenantName} an early mutual end to the lease`}
      />

      {/* Eviction Notice Modal Trigger */}
      <button
        type="button"
        onClick={() => {
          setError("");
          setIsOpen(true);
        }}
        className="px-4 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs sm:text-sm font-bold transition-colors min-h-[36px]"
      >
        Issue Notice
      </button>

      {/* Eviction Modal */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="eviction-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading) {
              setIsOpen(false);
            }
          }}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-rose-600 p-6 text-white">
              <h3 id="eviction-dialog-title" className="text-xl font-bold">
                Issue Eviction Notice
              </h3>
              <p className="opacity-90 text-sm mt-1">
                Initiate a legal 30-day notice for {tenantName}.
              </p>
            </div>

            <form onSubmit={(e) => e.preventDefault()} className="p-6">
              <div className="mb-4 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-sm">
                <strong>Legal Warning:</strong> This action will notify the
                tenant that they have 30 days to vacate the premises. You must
                provide a valid reason below.
              </div>

              <div className="mb-6">
                <label className="block text-sm font-bold text-slate-700 mb-2">
                  Reason for Eviction
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g., Rent arrears exceeding 60 days..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none text-slate-700 resize-none"
                />
              </div>

              {error && (
                <p className="text-rose-600 text-sm mb-4 font-medium">
                  {error}
                </p>
              )}

              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  disabled={loading}
                  className="flex-1 px-4 py-3 border border-slate-300 text-slate-700 rounded-xl font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <HoldToConfirmButton
                  onConfirm={confirmEviction}
                  canStart={validateReason}
                  isLoading={loading}
                  variant="danger"
                  size="md"
                  className="flex-1"
                  idleLabel="Hold to Issue"
                  holdingLabel="Keep holding..."
                  tapHintLabel="Hold 1.2s"
                  loadingLabel="Processing..."
                  ariaLabel={`Hold for 1.2 seconds, or hold Space or Enter, to issue eviction notice to ${tenantName}`}
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}