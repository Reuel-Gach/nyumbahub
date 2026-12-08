"use client";

import React, { useState } from "react";
import { recordOwnerRemittance } from "@/lib/actions/remittances";

export interface OwnerPayoutTarget {
  landlordId: string;
  ownerName: string;
  ownerEmail: string;
  balanceDue: number;
  properties: { id: string; title: string }[];
}

export default function RecordRemittanceForm({
  ownerTargets,
}: {
  ownerTargets: OwnerPayoutTarget[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedLandlordId, setSelectedLandlordId] = useState("");
  const [amount, setAmount] = useState("");

  const defaultPeriod = new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const selectedOwner = ownerTargets.find(
    (o) => o.landlordId === selectedLandlordId
  );

  function handleOwnerChange(newLandlordId: string) {
    setSelectedLandlordId(newLandlordId);
    const match = ownerTargets.find((o) => o.landlordId === newLandlordId);
    if (match && match.balanceDue > 0) {
      setAmount(match.balanceDue.toString());
    } else {
      setAmount("");
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);

    try {
      const formData = new FormData(e.currentTarget);
      await recordOwnerRemittance(formData);
      setIsOpen(false);
      setSelectedLandlordId("");
      setAmount("");
    } catch (error: any) {
      alert(error.message || "Failed to record owner remittance.");
    } finally {
      setIsLoading(false);
    }
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg font-bold text-sm transition-colors shadow-sm flex items-center gap-2"
      >
        <span>💸</span> Record Owner Payout
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="bg-blue-50 border-b border-blue-100 px-6 py-4 flex justify-between items-center">
          <div>
            <h2 className="text-lg font-bold text-blue-950">Record Owner Remittance</h2>
            <p className="text-xs text-blue-700">
              Log net rent disbursed to a property owner via M-Pesa or Bank.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-left">
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Property Owner *
            </label>
            <select
              name="landlordId"
              value={selectedLandlordId}
              onChange={(e) => handleOwnerChange(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium"
            >
              <option value="">-- Select Landlord --</option>
              {ownerTargets.map((owner) => (
                <option key={owner.landlordId} value={owner.landlordId}>
                  {owner.ownerName} (Due: Ksh {Math.max(0, owner.balanceDue).toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          {selectedOwner && (
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Building / Unit (Optional)
              </label>
              <select
                name="propertyId"
                defaultValue={
                  selectedOwner.properties.length === 1
                    ? selectedOwner.properties[0].id
                    : ""
                }
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              >
                <option value="">All Managed Units ({selectedOwner.properties.length})</option>
                {selectedOwner.properties.map((prop) => (
                  <option key={prop.id} value={prop.id}>
                    {prop.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Amount Sent (Ksh) *
              </label>
              <input
                type="number"
                name="amount"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                placeholder="e.g., 21000"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Channel *
              </label>
              <select
                name="paymentMethod"
                defaultValue="m-pesa"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-bold"
              >
                <option value="m-pesa">🟢 M-Pesa</option>
                <option value="bank_transfer">🏦 Bank Transfer</option>
                <option value="cash">💵 Cash</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                M-Pesa / Bank Ref *
              </label>
              <input
                type="text"
                name="referenceNumber"
                required
                placeholder="e.g., SJH921RMTT"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-mono uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Payout Date *
              </label>
              <input
                type="date"
                name="remittanceDate"
                defaultValue={new Date().toISOString().split("T")[0]}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Rent Period Covered
            </label>
            <input
              type="text"
              name="periodLabel"
              defaultValue={defaultPeriod}
              placeholder="e.g., December 2026"
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              name="notes"
              placeholder="e.g., Net payout after 10% commission & tap repair"
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || ownerTargets.length === 0}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {isLoading ? "Recording Payout..." : "Confirm & Record Payout"}
          </button>
        </form>
      </div>
    </div>
  );
}