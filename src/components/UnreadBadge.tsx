"use client";

import React, { useEffect, useState } from "react";
import { getUnreadCountForTour } from "@/lib/actions/messages";

export default function UnreadBadge({
  tourId,
  currentUserId,
  forceZero = false,
}: {
  tourId: string;
  currentUserId: string;
  forceZero?: boolean;
}) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (forceZero) {
      setCount(0);
      return;
    }

    let isMounted = true;

    const fetchCount = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      getUnreadCountForTour(tourId, currentUserId)
        .then((n) => {
          if (isMounted) setCount(n);
        })
        .catch(() => {});
    };

    fetchCount();
    const interval = setInterval(fetchCount, 12000);

    const handleVisibility = () => {
      if (!document.hidden) fetchCount();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      isMounted = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [tourId, currentUserId, forceZero]);

  if (forceZero || count === 0) return null;

  return (
    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-black text-white bg-rose-600 rounded-full shadow-2xs">
      {count > 9 ? "9+" : count}
    </span>
  );
}