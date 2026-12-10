"use client";

import React, { useEffect, useState } from "react";
import { submitTourRequest } from "../lib/actions/tours";

export interface VacantDoorOption {
  id: string;
  unitNumber: string | null;
  title: string;
  subType: string;
  pricePerMonth: number;
}

interface TourBookingFormProps {
  propertyId: string;
  landlordId: string;
  vacantDoors?: VacantDoorOption[];
  onSelectDoor?: (doorId: string) => void;
}

export default function TourBookingForm({
  propertyId,
  landlordId,
  vacantDoors = [],
  onSelectDoor,
}: TourBookingFormProps) {
  const [selectedPropertyId, setSelectedPropertyId] = useState(propertyId);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setSelectedPropertyId(propertyId);
  }, [propertyId]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const formData = new FormData(e.currentTarget);
      formData.set("propertyId", selectedPropertyId);
      formData.set("landlordId", landlordId);

      await submitTourRequest(formData);
      setSuccess(true);
    } catch (error: unknown) {
      console.error(error);
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Failed to submit request. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (success) {
    const bookedDoor = vacantDoors.find((d) => d.id === selectedPropertyId);
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 text-center">
        <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 font-bold">
          ✓
        </div>
        <h3 className="text-base font-bold text-emerald-900 mb-1">
          Tour Request Sent
        </h3>
        <p className="text-emerald-700 text-xs leading-relaxed">
          {bookedDoor?.unitNumber
            ? `Your viewing request for Door ${bookedDoor.unitNumber} has been sent.`
            : "The property manager will confirm your viewing time shortly."}
        </p>
      </div>
    );
  }

  return (
    <div className="pt-4 border-t border-slate-100">
      <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-1.5">
        <span>📅</span>
        <span>Schedule a Viewing</span>
      </h3>

      {errorMsg && (
        <div className="bg-rose-50 text-rose-700 p-2.5 rounded-lg text-xs font-medium mb-3 border border-rose-200">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        {vacantDoors.length > 1 && (
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
              Select Vacant Room / Door *
            </label>
            <select
              value={selectedPropertyId}
              onChange={(e) => {
                setSelectedPropertyId(e.target.value);
                onSelectDoor?.(e.target.value);
              }}
              className="w-full px-3 py-2 bg-blue-50/60 border border-blue-200 rounded-lg text-xs sm:text-sm font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
            >
              {vacantDoors.map((door) => (
                <option key={door.id} value={door.id}>
                  {door.unitNumber ? `Door ${door.unitNumber}` : door.title} —{" "}
                  {door.subType} (Ksh {door.pricePerMonth.toLocaleString()}/mo)
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
            Preferred Date *
          </label>
          <input
            type="date"
            name="tourDate"
            required
            min={new Date().toISOString().split("T")[0]}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
          />
        </div>

        <input
          type="text"
          name="tenantName"
          placeholder="Your Full Name *"
          required
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
          <input
            type="tel"
            name="tenantPhone"
            placeholder="Phone (e.g. 0712345678) *"
            required
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
          />

          <input
            type="email"
            name="tenantEmail"
            placeholder="Email Address *"
            required
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
          />
        </div>

        <textarea
          name="message"
          placeholder="Optional note (preferred time, questions)..."
          rows={2}
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none resize-none"
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className={`w-full py-2.5 rounded-lg text-xs sm:text-sm font-bold text-white shadow-xs transition-colors ${
            isSubmitting
              ? "bg-slate-400 cursor-not-allowed"
              : "bg-blue-600 hover:bg-blue-700"
          }`}
        >
          {isSubmitting ? "Sending..." : "Request Free Tour"}
        </button>
      </form>
    </div>
  );
}