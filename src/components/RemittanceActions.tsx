"use client";

import React, { useState } from "react";
import { deleteOwnerRemittance } from "@/lib/actions/remittances";

export default function RemittanceActions({
  remittanceId,
  canDelete,
}: {
  remittanceId: string;
  canDelete: boolean;
}) {
  const [isDeleting, setIsDeleting] = useState(false);

  if (!canDelete) {
    return (
      <div className="flex justify-end">
        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
          Disbursed
        </span>
      </div>
    );
  }

  async function handleDelete() {
    if (
      !window.confirm(
        "Delete this owner remittance record? The unpaid balance due to the owner will update automatically."
      )
    ) {
      return;
    }
    setIsDeleting(true);
    try {
      await deleteOwnerRemittance(remittanceId);
    } catch (error: any) {
      alert(error.message || "Failed to delete remittance record.");
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isDeleting}
        className={`p-1.5 rounded transition-colors ${
          isDeleting
            ? "text-red-300"
            : "text-slate-400 hover:text-red-600 hover:bg-red-50"
        }`}
        title="Delete Payout Record"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
          />
        </svg>
      </button>
    </div>
  );
}