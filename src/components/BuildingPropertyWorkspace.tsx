"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import ImageGallery from "./ImageGallery";
import TourBookingForm, { VacantDoorOption } from "./TourBookingForm";
import ShareListingButton from "./ShareListingButton";

export interface BuildingUnitDetail extends VacantDoorOption {
  isAvailable: boolean;
  isVerified?: boolean;
  description: string | null;
  imageUrl: string | null;
  gallery: string[] | null;
}

export interface BuildingPropertyDetailsData {
  id: string;
  title: string;
  buildingName: string | null;
  unitNumber: string | null;
  description: string | null;
  pricePerMonth: number;
  location: string;
  isAvailable: boolean;
  isVerified?: boolean;
  createdAt: string;
  imageUrl: string | null;
  gallery: string[] | null;
  category: string | null;
  subType: string | null;
}

export default function BuildingPropertyWorkspace({
  property,
  allBuildingUnits,
  managerDisplayName,
  isManagedByAgent,
  activeManagerId,
}: {
  property: BuildingPropertyDetailsData;
  allBuildingUnits: BuildingUnitDetail[];
  managerDisplayName: string;
  isManagedByAgent: boolean;
  activeManagerId: string;
}) {
  const vacantDoors = allBuildingUnits.filter((u) => u.isAvailable);
  const occupiedCount = Math.max(
    0,
    allBuildingUnits.length - vacantDoors.length
  );
  const isBuilding =
    Boolean(property.buildingName) || allBuildingUnits.length > 1;

  const initialSelectedId =
    vacantDoors.find((d) => d.id === property.id)?.id ||
    vacantDoors[0]?.id ||
    property.id;

  const [selectedDoorId, setSelectedDoorId] =
    useState<string>(initialSelectedId);

  const selectedUnit =
    allBuildingUnits.find((u) => u.id === selectedDoorId) || {
      id: property.id,
      unitNumber: property.unitNumber,
      title: property.title,
      subType: property.subType || "Property",
      pricePerMonth: property.pricePerMonth,
      isAvailable: property.isAvailable,
      isVerified: property.isVerified,
      description: property.description,
      imageUrl: property.imageUrl,
      gallery: property.gallery,
    };

  const hasAnyVacancy = isBuilding
    ? vacantDoors.length > 0
    : property.isAvailable;
  const isVerified = Boolean(property.isVerified || selectedUnit.isVerified);
  const headingTitle = property.buildingName || property.title;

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

          <ShareListingButton title={headingTitle} />
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Left Column: Gallery, Vacant Doors & Overview */}
          <div className="lg:col-span-2 space-y-4">
            <ImageGallery
              coverImage={selectedUnit.imageUrl || property.imageUrl}
              gallery={
                selectedUnit.gallery && selectedUnit.gallery.length > 0
                  ? selectedUnit.gallery
                  : property.gallery
              }
              title={headingTitle}
            />

            <div className="bg-white p-4 sm:p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
              {/* Tags + Verification + Availability */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${getCategoryStyles(
                      property.category
                    )}`}
                  >
                    {selectedUnit.subType || property.subType || "Property"}
                  </span>

                  {isVerified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <BadgeCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Verified Listing</span>
                    </span>
                  )}

                  {isBuilding && (
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      🏢 {allBuildingUnits.length} Total{" "}
                      {allBuildingUnits.length === 1 ? "Unit" : "Units"}
                    </span>
                  )}

                  {selectedUnit.unitNumber && (
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      Selected: Door {selectedUnit.unitNumber}
                    </span>
                  )}
                </div>

                {hasAnyVacancy ? (
                  <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    {isBuilding
                      ? `${vacantDoors.length} ${
                          vacantDoors.length === 1
                            ? "Vacant Room"
                            : "Vacant Rooms"
                        }`
                      : "Available Now"}
                  </span>
                ) : (
                  <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    Fully Occupied
                  </span>
                )}
              </div>

              {/* Title & Location */}
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  {headingTitle}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  📍 {property.location}
                </p>
              </div>

              {/* Verified Trust Note */}
              {isVerified && (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    <strong>NyumbaHub Verified:</strong> Ownership details and
                    listing information for this property have been reviewed by
                    platform administrators.
                  </p>
                </div>
              )}

              {/* PROMINENT VACANT DOORS LIST FOR BUILDINGS */}
              {isBuilding && (
                <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xs font-black uppercase tracking-wider text-slate-800">
                        Available Rooms / Doors ({vacantDoors.length} Vacant
                        {occupiedCount > 0 ? ` • ${occupiedCount} Occupied` : ""})
                      </h2>
                      {vacantDoors.length > 1 && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Tap any vacant door to view its rent and select it for
                          your tour.
                        </p>
                      )}
                    </div>
                  </div>

                  {vacantDoors.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {vacantDoors.map((door) => {
                        const isSelected = door.id === selectedDoorId;
                        return (
                          <button
                            key={door.id}
                            type="button"
                            onClick={() => setSelectedDoorId(door.id)}
                            className={`text-left p-2.5 rounded-lg border transition-all ${
                              isSelected
                                ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                                : "bg-white text-slate-800 border-slate-200 hover:border-blue-400"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold truncate">
                                {door.unitNumber
                                  ? `Door ${door.unitNumber}`
                                  : door.title}
                              </span>
                              <span
                                className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                  isSelected
                                    ? "bg-white/20 text-white"
                                    : "bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                Vacant
                              </span>
                            </div>
                            <span
                              className={`text-[11px] block mt-0.5 truncate ${
                                isSelected ? "text-blue-100" : "text-slate-500"
                              }`}
                            >
                              {door.subType}
                            </span>
                            <span
                              className={`text-xs font-black block mt-1 ${
                                isSelected ? "text-white" : "text-blue-600"
                              }`}
                            >
                              Ksh {door.pricePerMonth.toLocaleString()}/mo
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      All doors in this building are currently occupied.
                    </p>
                  )}
                </div>
              )}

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
                    {isBuilding ? "Selected Room" : "Unit Type"}
                  </span>
                  <span className="font-bold text-slate-800">
                    {isBuilding && selectedUnit.unitNumber
                      ? `Door ${selectedUnit.unitNumber} (${selectedUnit.subType})`
                      : selectedUnit.subType || "Standard"}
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
                  {selectedUnit.description ||
                    property.description ||
                    "No additional details provided."}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Rent & Tour Booking Card */}
          <div id="book-tour" className="lg:col-span-1 scroll-mt-20">
            <div className="bg-white p-4 sm:p-5 rounded-xl shadow-xs border border-slate-200 lg:sticky lg:top-20 space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  {isBuilding && selectedUnit.unitNumber
                    ? `Door ${selectedUnit.unitNumber} Monthly Rent`
                    : "Monthly Rent"}
                </span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-black text-blue-600">
                    Ksh {selectedUnit.pricePerMonth.toLocaleString()}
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
                    {isVerified ? " • Verified Property" : ""}
                  </p>
                </div>
              </div>

              {hasAnyVacancy ? (
                <TourBookingForm
                  propertyId={selectedDoorId}
                  landlordId={activeManagerId}
                  vacantDoors={vacantDoors}
                  onSelectDoor={setSelectedDoorId}
                />
              ) : (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-center">
                  <p className="text-xs font-bold text-slate-700">
                    Currently Off-Market
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    All units are occupied and not accepting viewing requests.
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
            {isBuilding && selectedUnit.unitNumber
              ? `Door ${selectedUnit.unitNumber} Rent`
              : "Monthly Rent"}
          </span>
          <span className="text-base font-black text-blue-600">
            Ksh {selectedUnit.pricePerMonth.toLocaleString()}
            <span className="text-[11px] font-normal text-slate-400">/mo</span>
          </span>
        </div>

        {hasAnyVacancy ? (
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