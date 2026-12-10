import React from "react";
import Link from "next/link";
import { db } from "@/db";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { and, eq, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import TourBookingForm from "@/components/TourBookingForm";
import ImageGallery from "@/components/ImageGallery";
import ShareListingButton from "@/components/ShareListingButton";

export default async function PropertyDetailsPage({
  params,
}: {
  params: { id: string };
}) {
  const agentUser = alias(users, "agent_user");

  const result = await db
    .select({
      id: properties.id,
      title: properties.title,
      buildingName: properties.buildingName,
      unitNumber: properties.unitNumber,
      description: properties.description,
      pricePerMonth: properties.pricePerMonth,
      location: properties.location,
      isAvailable: properties.isAvailable,
      createdAt: properties.createdAt,
      imageUrl: properties.imageUrl,
      gallery: properties.gallery,
      category: properties.category,
      subType: properties.subType,
      landlordId: properties.landlordId,
      landlordName: users.fullName,
      agentId: properties.agentId,
      agentName: agentUser.fullName,
      agencyName: agentUser.agencyName,
    })
    .from(properties)
    .leftJoin(users, eq(properties.landlordId, users.id))
    .leftJoin(agentUser, eq(properties.agentId, agentUser.id))
    .where(eq(properties.id, params.id))
    .limit(1);

  const property = result[0];

  if (!property) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center">
        <div className="bg-white p-6 rounded-xl shadow-xs border border-slate-200 max-w-sm w-full">
          <h1 className="text-lg font-bold text-slate-900 mb-1">
            Property Not Found
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mb-4">
            This listing may have been removed or is no longer available.
          </p>
          <Link
            href="/"
            className="inline-block px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg"
          >
            Back to Listings
          </Link>
        </div>
      </div>
    );
  }

  // Fetch other vacant doors in the same building
  const otherAvailableDoors = property.buildingName
    ? await db
        .select({
          id: properties.id,
          unitNumber: properties.unitNumber,
          title: properties.title,
          subType: properties.subType,
          pricePerMonth: properties.pricePerMonth,
        })
        .from(properties)
        .where(
          and(
            eq(properties.buildingName, property.buildingName),
            eq(properties.landlordId, property.landlordId),
            eq(properties.isAvailable, true),
            ne(properties.id, property.id)
          )
        )
    : [];

  const getCategoryStyles = (category: string | null) => {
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

  const isManagedByAgent = Boolean(property.agentId);
  const managerDisplayName = isManagedByAgent
    ? property.agencyName || property.agentName || "Managing Agent"
    : property.landlordName || "Property Owner";
  const activeManagerId = property.agentId || property.landlordId;

  return (
    <div className="min-h-screen bg-slate-50 pt-4 pb-24 lg:pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        {/* Top Navigation + Share */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-slate-500 hover:text-blue-600 transition-colors"
          >
            &larr; All Listings
          </Link>

          <ShareListingButton title={property.title} />
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Left Column: Gallery, Overview & Building Doors */}
          <div className="lg:col-span-2 space-y-4">
            <ImageGallery
              coverImage={property.imageUrl}
              gallery={property.gallery}
              title={property.title}
            />

            <div className="bg-white p-4 sm:p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
              {/* Tags + Availability */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${getCategoryStyles(
                      property.category
                    )}`}
                  >
                    {property.subType || "Property"}
                  </span>

                  {property.buildingName && (
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      🏢 {property.buildingName}
                    </span>
                  )}

                  {property.unitNumber && (
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      Door {property.unitNumber}
                    </span>
                  )}
                </div>

                {property.isAvailable ? (
                  <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    Available Now
                  </span>
                ) : (
                  <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    Off-Market
                  </span>
                )}
              </div>

              {/* Title & Location */}
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  {property.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  📍 {property.location}
                </p>
              </div>

              {/* Compact 3-Column Quick Specs Strip */}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Category
                  </span>
                  <span className="font-bold text-slate-800">
                    {property.category || "Residential"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Unit Type
                  </span>
                  <span className="font-bold text-slate-800">
                    {property.subType || "Standard"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Listed
                  </span>
                  <span className="font-bold text-slate-800">
                    {new Date(property.createdAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </div>
              </div>

              {/* Description */}
              <div className="pt-2 border-t border-slate-100">
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                  Property Details
                </h2>
                <div className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {property.description || "No additional details provided."}
                </div>
              </div>
            </div>

            {/* Other Available Doors in Same Building */}
            {otherAvailableDoors.length > 0 && (
              <div className="bg-white p-4 sm:p-5 rounded-xl shadow-xs border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black uppercase tracking-wider text-slate-600">
                    🏢 Other Available Doors in {property.buildingName}
                  </h2>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    {otherAvailableDoors.length} vacant
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {otherAvailableDoors.map((door) => (
                    <Link
                      key={door.id}
                      href={`/properties/${door.id}`}
                      className="p-3 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition-all"
                    >
                      <span className="text-xs font-extrabold text-slate-900 block">
                        {door.unitNumber ? `Door ${door.unitNumber}` : door.title}
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        {door.subType}
                      </span>
                      <span className="text-xs font-black text-blue-600 mt-1 block">
                        Ksh {door.pricePerMonth.toLocaleString()}/mo
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Rent & Tour Booking Card */}
          <div id="book-tour" className="lg:col-span-1 scroll-mt-20">
            <div className="bg-white p-4 sm:p-5 rounded-xl shadow-xs border border-slate-200 lg:sticky lg:top-20 space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Monthly Rent
                </span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-black text-blue-600">
                    Ksh {property.pricePerMonth.toLocaleString()}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">
                    / month
                  </span>
                </div>
              </div>

              {/* Manager Badge */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                <div className="w-9 h-9 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center font-bold text-sm uppercase shrink-0">
                  {managerDisplayName.charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                    {managerDisplayName}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium">
                    ✓ {isManagedByAgent ? "Verified Agent" : "Verified Owner"}
                  </p>
                </div>
              </div>

              {property.isAvailable ? (
                <TourBookingForm
                  propertyId={property.id}
                  landlordId={activeManagerId}
                />
              ) : (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-center">
                  <p className="text-xs font-bold text-slate-700">
                    Currently Off-Market
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    This unit is occupied and not accepting viewing requests.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Bottom CTA Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 block leading-none">
            Monthly Rent
          </span>
          <span className="text-base font-black text-blue-600">
            Ksh {property.pricePerMonth.toLocaleString()}
            <span className="text-[11px] font-normal text-slate-400">/mo</span>
          </span>
        </div>

        {property.isAvailable ? (
          <a
            href="#book-tour"
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
          >
            Book a Tour
          </a>
        ) : (
          <span className="px-3 py-2 bg-slate-100 text-slate-500 text-xs font-bold rounded-lg">
            Off-Market
          </span>
        )}
      </div>
    </div>
  );
}