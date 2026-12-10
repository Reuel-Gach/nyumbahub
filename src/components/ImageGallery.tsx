"use client";

import React, { useRef, useState } from "react";

interface ImageGalleryProps {
  coverImage: string | null;
  gallery: string[] | null;
  title: string;
}

export default function ImageGallery({
  coverImage,
  gallery,
  title,
}: ImageGalleryProps) {
  const allImages = [coverImage, ...(gallery || [])].filter(
    Boolean
  ) as string[];
  const [currentIndex, setCurrentIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const nextImage = () => {
    setCurrentIndex((prev) => (prev === allImages.length - 1 ? 0 : prev + 1));
  };

  const prevImage = () => {
    setCurrentIndex((prev) => (prev === 0 ? allImages.length - 1 : prev - 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || allImages.length <= 1) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) nextImage();
      else prevImage();
    }
    touchStartX.current = null;
  };

  if (allImages.length === 0) {
    return (
      <div className="w-full h-60 sm:h-80 bg-slate-200 rounded-xl border border-slate-300 flex items-center justify-center text-slate-400 text-xs font-medium">
        No Photos Available
      </div>
    );
  }

  if (allImages.length === 1) {
    return (
      <div className="w-full h-64 sm:h-[420px] bg-slate-900 rounded-xl overflow-hidden shadow-xs">
        <img
          src={allImages[0]}
          alt={title}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative w-full h-64 sm:h-[420px] bg-slate-900 rounded-xl overflow-hidden shadow-xs select-none"
      >
        <img
          key={currentIndex}
          src={allImages[currentIndex]}
          alt={`${title} - Photo ${currentIndex + 1}`}
          className="w-full h-full object-cover"
        />

        {/* Prev / Next Controls */}
        <button
          type="button"
          onClick={prevImage}
          aria-label="Previous photo"
          className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/85 hover:bg-white text-slate-800 p-2 rounded-full shadow-sm backdrop-blur-xs transition-colors"
        >
          <svg
            className="w-4 h-4 sm:w-5 sm:h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={nextImage}
          aria-label="Next photo"
          className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/85 hover:bg-white text-slate-800 p-2 rounded-full shadow-sm backdrop-blur-xs transition-colors"
        >
          <svg
            className="w-4 h-4 sm:w-5 sm:h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
              d="M9 5l7 7-7 7"
            />
          </svg>
        </button>

        {/* Counter Badge */}
        <div className="absolute top-3 right-3 bg-slate-900/75 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full backdrop-blur-xs">
          {currentIndex + 1} / {allImages.length}
        </div>

        {/* Mobile Dot Indicators */}
        <div className="sm:hidden absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
          {allImages.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              aria-label={`Photo ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === currentIndex ? "w-4 bg-white" : "w-1.5 bg-white/60"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Compact Desktop Thumbnail Strip */}
      <div className="hidden sm:flex items-center gap-2 overflow-x-auto no-scrollbar">
        {allImages.map((src, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setCurrentIndex(idx)}
            className={`relative w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
              idx === currentIndex
                ? "border-blue-600 opacity-100"
                : "border-transparent opacity-65 hover:opacity-100"
            }`}
          >
            <img
              src={src}
              alt={`Thumbnail ${idx + 1}`}
              className="w-full h-full object-cover"
            />
          </button>
        ))}
      </div>
    </div>
  );
}