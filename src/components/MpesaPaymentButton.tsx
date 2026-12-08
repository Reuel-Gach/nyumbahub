"use client";

import React, { useState, useEffect } from "react";
import { submitTenantPaymentReceipt } from "@/lib/actions/payments";

interface MpesaPaymentProps {
  leaseId: string;
  amount: number;
  propertyTitle: string;
}

export default function MpesaPaymentButton({ leaseId, amount, propertyTitle }: MpesaPaymentProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [amountPaid, setAmountPaid] = useState(amount.toString());
  const [paymentMethod, setPaymentMethod] = useState<"m-pesa" | "bank_transfer" | "cash">("m-pesa");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleOpenClick = () => {
    setIsOpen(true);
    setAmountPaid(amount.toString());
    setReferenceNumber("");
    setNotes("");
    setMessage("");
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const formData = new FormData();
      formData.set("leaseId", leaseId);
      formData.set("amountPaid", amountPaid);
      formData.set("paymentMethod", paymentMethod);
      formData.set("referenceNumber", referenceNumber);
      formData.set("notes", notes);

      await submitTenantPaymentReceipt(formData);

      setMessage("Receipt submitted! Your agent or landlord will confirm it shortly.");
      
      setTimeout(() => {
        setIsOpen(false);
        setMessage("");
      }, 2200);
    } catch (err: any) {
      setError(err.message || "Failed to submit receipt.");
    } finally {
      setLoading(false);
    }
  };

  if (!isMounted) {
    return (
      <button disabled className="w-full bg-slate-300 text-slate-500 px-4 py-3 rounded-lg font-bold flex items-center justify-center gap-2 cursor-wait">
        Loading Payment...
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpenClick}
        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 rounded-lg font-bold shadow-sm transition-colors flex items-center justify-center gap-2 relative z-10"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        Log Rent Payment Receipt
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-emerald-600 p-6 text-white text-center relative">
              <button 
                type="button"
                onClick={() => setIsOpen(false)}
                className="absolute top-4 right-4 text-white hover:text-emerald-200"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
              <h3 className="text-2xl font-bold mb-1">Submit Rent Receipt</h3>
              <p className="opacity-90 text-sm">{propertyTitle}</p>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-600 leading-relaxed">
                Send your rent via M-Pesa or bank transfer to your managing agent or landlord, then enter the <strong>Transaction Code</strong> below for ledger verification.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Amount Paid (Ksh) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Channel *
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as "m-pesa" | "bank_transfer" | "cash")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none font-semibold text-slate-800 bg-white"
                  >
                    <option value="m-pesa">🟢 M-Pesa</option>
                    <option value="bank_transfer">🏦 Bank Transfer</option>
                    <option value="cash">💵 Cash</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  M-Pesa / Transaction Code *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., SJD789QK12"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value.toUpperCase())}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none font-mono text-base uppercase tracking-wider"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., December 2026 Rent"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                />
              </div>

              {error && <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm font-medium border border-red-200">{error}</div>}
              {message && <div className="p-3 bg-emerald-50 text-emerald-800 rounded-lg text-sm font-bold border border-emerald-200">{message}</div>}

              <button
                type="submit"
                disabled={loading || !referenceNumber.trim()}
                className="w-full px-4 py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center justify-center"
              >
                {loading ? "Submitting Receipt..." : "Submit for Verification"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}