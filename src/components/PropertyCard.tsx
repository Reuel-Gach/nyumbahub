import React from "react";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";

export interface PublicPropertyCardItem {
  id: string;
  title: string;
  buildingName?: string | null;
  unitNumber?: string | null;
  description?: string | null;
  pricePerMonth: number;
  minPrice?: number;
  maxPrice?: number;
  location: string;
  imageUrl?: string | null;
  gallery?: string[] | null;
  category?: string | null;
  subType?: string | null;
  unitTypes?: string[];
  vacantDoorsCount?: number;
  doorLabels?: string[];
  isVerified?: boolean;
  status?: string | null;
}

export default function PropertyCard({
  property,
}: {
  property: PublicPropertyCardItem;
}) {
  const galleryCount = property.gallery?.length || 0;
  const totalImages = (property.imageUrl ? 1 : 0) + galleryCount;

  const vacantCount = property.vacantDoorsCount ?? 1;
  const isMultiDoorBuilding = Boolean(property.buildingName) || vacantCount > 1;
  const minRent = property.minPrice ?? property.pricePerMonth;
  const maxRent = property.maxPrice ?? property.pricePerMonth;
  const hasVariableRent = maxRent > minRent;

  const displayTitle = property.buildingName || property.title;
  const typeLabel =
    property.unitTypes && property.unitTypes.length > 1
      ? `${property.unitTypes.length} Unit Types`
      : property.subType || property.category || "Property";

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
            alt={displayTitle}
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
          {typeLabel}
        </span>

        {/* Vacant Doors Badge for Buildings */}
        {isMultiDoorBuilding && (
          <span className="absolute top-2.5 right-2.5 bg-emerald-600 text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-md shadow-xs">
            🏢 {vacantCount} {vacantCount === 1 ? "Vacant Door" : "Vacant Doors"}
          </span>
        )}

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
              {displayTitle}
            </h2>

            {property.isVerified ? (
              <span
                title="Verified by NyumbaHub"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0"
              >
                <BadgeCheck className="w-3 h-3 text-emerald-600" />
                <span>Verified</span>
              </span>
            ) : (
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0"
                title="Available"
              />
            )}
          </div>

          <p className="text-xs text-slate-500 mt-1 line-clamp-1">
            📍 {property.location}
          </p>

          {/* Vacant Door Numbers Preview */}
          {property.doorLabels && property.doorLabels.length > 0 ? (
            <p className="text-[11px] font-semibold text-emerald-700 mt-1.5 line-clamp-1">
              Vacant: {property.doorLabels.slice(0, 5).join(", ")}
              {property.doorLabels.length > 5
                ? ` +${property.doorLabels.length - 5} more`
                : ""}
            </p>
          ) : (
            property.description && (
              <p className="text-xs text-slate-400 mt-1.5 line-clamp-1">
                {property.description}
              </p>
            )
          )}
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
          <div>
            {hasVariableRent && (
              <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">
                From
              </span>
            )}
            <span className="text-base sm:text-lg font-black text-blue-600">
              Ksh {minRent.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400 font-medium">/mo</span>
          </div>

          <span className="text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors">
            {isMultiDoorBuilding ? "View Units →" : "View →"}
          </span>
        </div>
      </div>
    </Link>
  );
}