"use client";

import React, { useState } from "react";
import { logPropertyExpense } from "@/lib/actions/expenses";

interface ManagedPropertyOption {
  id: string;
  title: string;
  location: string;
}

export default function LogExpenseForm({
  managedProperties,
}: {
  managedProperties: ManagedPropertyOption[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);

    try {
      const formData = new FormData(e.currentTarget);
      await logPropertyExpense(formData);
      setIsOpen(false);
    } catch (error: any) {
      alert(error.message || "Failed to log expense.");
    } finally {
      setIsLoading(false);
    }
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-4 py-2.5 rounded-lg font-bold text-sm transition-colors shadow-sm flex items-center gap-2"
      >
        <span>🧾</span> Log Repair / Expense
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="bg-rose-50 border-b border-rose-100 px-6 py-4 flex justify-between items-center">
          <div>
            <h2 className="text-lg font-bold text-rose-950">Log Repair / Expense Deduction</h2>
            <p className="text-xs text-rose-700">Record maintenance bills or vendor receipts against a unit.</p>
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
              Select Unit / Building *
            </label>
            <select
              name="propertyId"
              required
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500 outline-none text-sm font-medium"
            >
              <option value="">-- Choose Property --</option>
              {managedProperties.map((prop) => (
                <option key={prop.id} value={prop.id}>
                  {prop.title} ({prop.location})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Repair / Expense Description *
            </label>
            <input
              type="text"
              name="title"
              required
              placeholder="e.g., Kitchen sink pipe replacement"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500 outline-none text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Amount (Ksh) *
              </label>
              <input
                type="number"
                name="amount"
                min={1}
                required
                placeholder="e.g., 1500"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500 outline-none text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Category *
              </label>
              <select
                name="category"
                defaultValue="plumbing"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500 outline-none text-sm font-medium"
              >
                <option value="plumbing">Plumbing</option>
                <option value="electrical">Electrical</option>
                <option value="painting">Painting &amp; Masonry</option>
                <option value="carpentry">Carpentry &amp; Locks</option>
                <option value="security">Security / Caretaker</option>
                <option value="cleaning">Cleaning / Garbage</option>
                <option value="utilities">Water / Power Bill</option>
                <option value="other">Other Expense</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Expense Date *
              </label>
              <input
                type="date"
                name="expenseDate"
                defaultValue={new Date().toISOString().split("T")[0]}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Receipt / M-Pesa Ref
              </label>
              <input
                type="text"
                name="receiptReference"
                placeholder="e.g., SJE419PLMB"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500 outline-none text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Vendor / Receipt Notes (Optional)
            </label>
            <input
              type="text"
              name="notes"
              placeholder="e.g., Paid fundi Kamau + gate valve from hardware"
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500 outline-none text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              name="deductFromOwner"
              defaultChecked
              className="mt-0.5 rounded border-amber-400 text-rose-600 focus:ring-rose-500"
            />
            <span className="text-xs text-amber-950 leading-snug">
              <strong>Deduct from Owner Remittance:</strong> Automatically subtract this repair cost from the landlord&apos;s net payout.
            </span>
          </label>

          <button
            type="submit"
            disabled={isLoading || managedProperties.length === 0}
            className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {isLoading ? "Saving Expense..." : "Record Expense"}
          </button>
        </form>
      </div>
    </div>
  );
}