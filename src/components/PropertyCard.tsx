import React from "react";
import Link from "next/link";

export interface PublicPropertyCardItem {
  id: string;
  title: string;
  description?: string | null;
  pricePerMonth: number;
  location: string;
  imageUrl?: string | null;
  gallery?: string[] | null;
  category?: string | null;
  subType?: string | null;
  status?: string | null;
}

export default function PropertyCard({
  property,
}: {
  property: PublicPropertyCardItem;
}) {
  const galleryCount = property.gallery?.length || 0;
  const totalImages = (property.imageUrl ? 1 : 0) + galleryCount;

  const getCategoryStyles = (category?: string | null) => {
    switch (category) {
      case "Commercial":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Land":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Residential":
      default:
        return "bg-blue-50 text-blue-700 border-blue-200";
    }
  };

  return (
    <Link
      href={`/properties/${property.id}`}
      className="group bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden hover:shadow-md hover:border-slate-300 transition-all flex flex-col"
    >
      {/* Thumbnail */}
      <div className="relative aspect-[16/10] w-full bg-slate-100 overflow-hidden">
        {property.imageUrl ? (
          <img
            src={property.imageUrl}
            alt={property.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-medium">
            No Photo
          </div>
        )}

        {/* Sub-type pill */}
        <span
          className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border shadow-2xs backdrop-blur-xs ${getCategoryStyles(
            property.category
          )}`}
        >
          {property.subType || property.category || "Property"}
        </span>

        {/* Photo count badge */}
        {totalImages > 1 && (
          <span className="absolute bottom-2.5 right-2.5 bg-slate-900/75 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
            📸 {totalImages}
          </span>
        )}
      </div>

      {/* Details */}
      <div className="p-3.5 sm:p-4 flex-grow flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-bold text-slate-900 text-sm sm:text-base line-clamp-1 group-hover:text-blue-600 transition-colors">
              {property.title}
            </h2>
            {property.status === "active_listing" && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" title="Active Listing" />
            )}
          </div>

          <p className="text-xs text-slate-500 mt-1 line-clamp-1">
            📍 {property.location}
          </p>

          {property.description && (
            <p className="text-xs text-slate-400 mt-1.5 line-clamp-1">
              {property.description}
            </p>
          )}
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
          <div>
            <span className="text-base sm:text-lg font-black text-blue-600">
              Ksh {property.pricePerMonth.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400 font-medium">/mo</span>
          </div>

          <span className="text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors">
            View &rarr;
          </span>
        </div>
      </div>
    </Link>
  );
}