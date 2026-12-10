"use client";

import React, { useState } from "react";
import { logPayment } from "@/lib/actions/payments";

export interface PaymentLeaseOption {
  id: string;
  rentAmount: number;
  propertyTitle: string;
  tenantName: string | null;
}

export default function LogPaymentForm({
  activeLeases = [],
  preselectedLease,
  defaultAmount,
  defaultDate,
  variant = "header",
  buttonLabel,
  onSuccess,
}: {
  activeLeases?: PaymentLeaseOption[];
  preselectedLease?: PaymentLeaseOption;
  defaultAmount?: number;
  defaultDate?: string;
  variant?: "header" | "row";
  buttonLabel?: string;
  onSuccess?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const initialLease = preselectedLease || activeLeases[0];
  const [selectedLeaseId, setSelectedLeaseId] = useState(initialLease?.id || "");
  const [amountPaid, setAmountPaid] = useState(
    (defaultAmount ?? initialLease?.rentAmount ?? "").toString()
  );

  function openModal() {
    const target = preselectedLease || activeLeases[0];
    setSelectedLeaseId(target?.id || "");
    setAmountPaid((defaultAmount ?? target?.rentAmount ?? "").toString());
    setErrorMessage("");
    setIsOpen(true);
  }

  function handleLeaseChange(leaseId: string) {
    setSelectedLeaseId(leaseId);
    const found = activeLeases.find((l) => l.id === leaseId);
    if (found) {
      setAmountPaid(found.rentAmount.toString());
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage("");

    try {
      const formData = new FormData(e.currentTarget);
      if (preselectedLease) {
        formData.set("leaseId", preselectedLease.id);
      }
      await logPayment(formData);
      setIsOpen(false);
      if (onSuccess) onSuccess();
    } catch (error: any) {
      setErrorMessage(error.message || "Failed to log payment.");
    } finally {
      setIsLoading(false);
    }
  }

  if (!isOpen) {
    if (variant === "row") {
      return (
        <button
          type="button"
          onClick={openModal}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold text-xs transition-colors shadow-sm whitespace-nowrap"
        >
          {buttonLabel || "Record Payment"}
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={openModal}
        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg font-bold text-sm transition-colors shadow-sm flex items-center gap-2"
      >
        <span>+</span> {buttonLabel || "Log Payment"}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden text-left">
        <div className="bg-emerald-50 border-b border-emerald-100 px-6 py-4 flex justify-between items-center">
          <div>
            <h2 className="text-lg font-bold text-emerald-950">Record Rent Payment</h2>
            <p className="text-xs text-emerald-700">
              Log a verified M-Pesa, bank, or cash receipt directly onto the ledger.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="text-slate-400 hover:text-slate-600 text-xl font-bold"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          {preselectedLease ? (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="block text-[11px] font-bold text-slate-400 uppercase">
                Unit &amp; Tenant
              </span>
              <span className="block text-sm font-bold text-slate-800">
                {preselectedLease.propertyTitle}
              </span>
              {preselectedLease.tenantName && (
                <span className="block text-xs text-slate-500">
                  Tenant: {preselectedLease.tenantName}
                </span>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Select Unit &amp; Tenant *
              </label>
              <select
                name="leaseId"
                value={selectedLeaseId}
                onChange={(e) => handleLeaseChange(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-semibold"
              >
                {activeLeases.map((lease) => (
                  <option key={lease.id} value={lease.id}>
                    {lease.propertyTitle} — {lease.tenantName || "Tenant"} (Ksh{" "}
                    {lease.rentAmount.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Amount Paid (Ksh) *
              </label>
              <input
                type="number"
                name="amountPaid"
                min={1}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Payment Channel *
              </label>
              <select
                name="paymentMethod"
                defaultValue="m-pesa"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-semibold"
              >
                <option value="m-pesa">M-Pesa</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                M-Pesa / Ref Code
              </label>
              <input
                type="text"
                name="referenceNumber"
                placeholder="e.g. SL48K92MPT"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-mono uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Payment Date *
              </label>
              <input
                type="date"
                name="paymentDate"
                defaultValue={defaultDate || new Date().toISOString().split("T")[0]}
                required
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              name="notes"
              placeholder="e.g. December rent balance"
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || (!preselectedLease && activeLeases.length === 0)}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {isLoading ? "Saving Payment..." : "Save Verified Payment"}
          </button>
        </form>
      </div>
    </div>
  );
}