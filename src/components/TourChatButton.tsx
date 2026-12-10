"use client";

import React, { useState } from "react";
import TourChatModal from "./TourChatModal";
import UnreadBadge from "./UnreadBadge";

interface TourChatButtonTourProp {
  id: string;
  propertyTitle: string;
  tourDate: Date | string;
  status: string;
  tenantName?: string | null;
  tenantPhone?: string | null;
  message?: string | null;
}

export default function TourChatButton({
  tour,
  currentUserId,
}: {
  tour: TourChatButtonTourProp;
  currentUserId: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [hasCleared, setHasCleared] = useState(false);

  const handleOpen = () => {
    setIsOpen(true);
    setHasCleared(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="text-xs font-bold text-blue-700 hover:text-blue-800 inline-flex items-center justify-center gap-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-lg transition-colors w-full sm:w-auto"
      >
        <svg
          className="w-3.5 h-3.5 shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
          />
        </svg>
        <span>Chat</span>

        <UnreadBadge
          tourId={tour.id}
          currentUserId={currentUserId}
          forceZero={hasCleared}
        />
      </button>

      {isOpen && (
        <TourChatModal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          tourId={tour.id}
          propertyTitle={tour.propertyTitle}
          tourDate={tour.tourDate}
          status={tour.status}
          currentUserId={currentUserId}
          counterpartyName={tour.tenantName}
          counterpartyPhone={tour.tenantPhone}
          initialNote={tour.message}
          onMessagesRead={() => setHasCleared(true)}
        />
      )}
    </>
  );
}