import React from "react";
import Link from "next/link";
import { getGroupedMarketplaceListings } from "../lib/actions/properties";
import SearchBar from "../components/SearchBar";
import PropertyCard from "../components/PropertyCard";

export const dynamic = "force-dynamic";

export default async function RootPage({
  searchParams,
}: {
  searchParams: {
    query?: string;
    maxPrice?: string;
    category?: string;
    verified?: string;
  };
}) {
  const query = searchParams.query || undefined;
  const maxPrice = searchParams.maxPrice
    ? parseInt(searchParams.maxPrice, 10)
    : undefined;
  const category = searchParams.category || undefined;
  const verifiedOnly = searchParams.verified === "true";

  const propertyList = await getGroupedMarketplaceListings({
    query,
    maxPrice,
    category,
    verifiedOnly,
  });

  const verifiedListingsCount = propertyList.filter(
    (p) => p.isVerified
  ).length;
  const showVerifiedFilter = verifiedListingsCount >= 15 || verifiedOnly;

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-4">
        {/* Compact Header */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Find Your Next Home
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
              Verified rentals &amp; commercial spaces
            </p>
          </div>

          <span className="text-xs font-bold bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full shrink-0">
            {propertyList.length}{" "}
            {propertyList.length === 1 ? "listing" : "listings"}
          </span>
        </div>

        {/* Compact Search, Conditional Verified Toggle & Category Pills */}
        <SearchBar showVerifiedFilter={showVerifiedFilter} />

        {/* Property Grid */}
        {propertyList && propertyList.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 pt-1">
            {propertyList.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12 px-4 bg-white rounded-xl shadow-xs border border-slate-200">
            <h3 className="text-sm sm:text-base font-bold text-slate-800 mb-1">
              No listings match your search
            </h3>
            <p className="text-slate-500 text-xs sm:text-sm mb-4">
              Try clearing your filters or searching a nearby area.
            </p>
            <Link
              href="/"
              className="inline-block px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors"
            >
              Reset Filters
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}