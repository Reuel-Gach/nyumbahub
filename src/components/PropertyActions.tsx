"use client";

import React, { useTransition } from "react";
import Link from "next/link";
import { deleteProperty } from "../lib/actions/properties";
git status && npx tsc --noEmit && npm run buildimport HoldToConfirmButton from "./HoldToConfirmButton";

interface PropertyActionsProps {
  propertyId: string;
}

export default function PropertyActions({ propertyId }: PropertyActionsProps) {
  const [isPending, startTransition] = useTransition();

  const handleDelete = () => {
    startTransition(async () => {
      try {
        await deleteProperty(propertyId);
      } catch (error) {
        console.error("Deletion error:", error);
        alert("Failed to delete the property. Please try again.");
      }
    });
  };

  return (
    <div className="flex items-center gap-2.5 mt-2 md:mt-0">
      <Link
        href={`/mgmt/properties/${propertyId}/edit`}
        className="px-4 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-sm text-center min-h-[36px] inline-flex items-center justify-center"
      >
        Edit
      </Link>

      <HoldToConfirmButton
        onConfirm={handleDelete}
        isLoading={isPending}
        variant="danger"
        size="sm"
        idleLabel="Hold to Delete"
        holdingLabel="Keep holding..."
        tapHintLabel="Hold 1.2s"
        loadingLabel="Deleting..."
        ariaLabel="Hold for 1.2 seconds, or hold Space or Enter, to delete this property listing"
      />
    </div>
  );
}