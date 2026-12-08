"use client";

import React, { useState } from "react";
import { assignTenantToUnit } from "@/lib/actions/leases";

export interface AssignableUnitOption {
  id: string;
  title: string;
  location: string;
  pricePerMonth: number;
  isAvailable: boolean;
}

export default function AssignTenantModal({
  assignableUnits = [],
  preselectedUnit,
  variant = "header",
}: {
  assignableUnits?: AssignableUnitOption[];
  preselectedUnit?: AssignableUnitOption;
  variant?: "header" | "row";
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const initialUnit = preselectedUnit || assignableUnits[0];
  const [selectedPropertyId, setSelectedPropertyId] = useState(
    initialUnit?.id || ""
  );
  const [rentAmount, setRentAmount] = useState(
    initialUnit ? initialUnit.pricePerMonth.toString() : ""
  );

  function openModal() {
    const target = preselectedUnit || assignableUnits[0];
    setSelectedPropertyId(target?.id || "");
    setRentAmount(target ? target.pricePerMonth.toString() : "");
    setErrorMessage("");
    setIsOpen(true);
  }

  function handleUnitChange(newPropertyId: string) {
    setSelectedPropertyId(newPropertyId);
    const match = assignableUnits.find((u) => u.id === newPropertyId);
    if (match) {
      setRentAmount(match.pricePerMonth.toString());
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage("");

    try {
      const formData = new FormData(e.currentTarget);
      if (preselectedUnit) {
        formData.set("propertyId", preselectedUnit.id);
      }
      await assignTenantToUnit(formData);
      setIsOpen(false);
    } catch (error: any) {
      setErrorMessage(error.message || "Failed to assign tenant.");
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
          + Assign Tenant
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={openModal}
        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg font-bold text-sm transition-colors shadow-sm flex items-center gap-2"
      >
        <span>👤</span> Assign Tenant
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden text-left">
        <div className="bg-emerald-50 border-b border-emerald-100 px-6 py-4 flex justify-between items-center">
          <div>
            <h2 className="text-lg font-bold text-emerald-950">
              Assign Tenant to Unit
            </h2>
            <p className="text-xs text-emerald-700">
              Onboard an existing resident or walk-in tenant directly onto the rent ledger.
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

          {/* Unit Selection or Locked Unit Display */}
          {preselectedUnit ? (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="block text-[11px] font-bold text-slate-400 uppercase">
                Selected Door / Unit
              </span>
              <span className="block text-sm font-bold text-slate-800">
                {preselectedUnit.title}
              </span>
              <span className="block text-xs text-slate-500">
                📍 {preselectedUnit.location}
              </span>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Select Unit / Door *
              </label>
              <select
                name="propertyId"
                value={selectedPropertyId}
                onChange={(e) => handleUnitChange(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-semibold"
              >
                {assignableUnits.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.title} — Ksh {unit.pricePerMonth.toLocaleString()}/mo{" "}
                    {!unit.isAvailable ? "(Needs Tenant Link)" : "(Vacant)"}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Tenant Full Name *
            </label>
            <input
              type="text"
              name="tenantName"
              required
              placeholder="e.g., Peter Kamau"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                M-Pesa Phone *
              </label>
              <input
                type="tel"
                name="tenantPhone"
                required
                placeholder="e.g., 0712345678"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                name="tenantEmail"
                placeholder="tenant@example.com"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Monthly Rent (Ksh) *
              </label>
              <input
                type="number"
                name="rentAmount"
                min={1}
                value={rentAmount}
                onChange={(e) => setRentAmount(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Lease Duration
              </label>
              <select
                name="leaseDuration"
                defaultValue="Month-to-Month"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-semibold"
              >
                <option value="Month-to-Month">Month-to-Month</option>
                <option value="6 Months">6 Months</option>
                <option value="1 Year">1 Year</option>
                <option value="2 Years">2 Years</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Move-In / Lease Start Date *
            </label>
            <input
              type="date"
              name="startDate"
              defaultValue={new Date().toISOString().split("T")[0]}
              required
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              You can pick a past date if onboarding an existing tenant.
            </p>
          </div>

          <button
            type="submit"
            disabled={isLoading || (!preselectedUnit && assignableUnits.length === 0)}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {isLoading ? "Assigning Tenant..." : "Confirm & Activate Lease"}
          </button>
        </form>
      </div>
    </div>
  );
}