"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  createProperty,
  bulkCreateProperties,
  getManagedOwnersForSelector,
} from "../../../../../lib/actions/properties";
import { UploadDropzone } from "../../../../../utils/uploadthing";
import {
  getCategories,
  getSubTypesByCategory,
  PropertyCategory,
} from "../../../../../lib/constants/propertyTypes";

interface BulkDoorRow {
  id: string;
  unitNumber: string;
  rentAmount: number;
  status: "vacant" | "occupied";
}

interface ExistingOwnerOption {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
}

export default function NewPropertyPage() {
  const [entryMode, setEntryMode] = useState<"single" | "bulk">("single");
  const [showGalleryDrawer, setShowGalleryDrawer] = useState(false);
  const [doorGenMode, setDoorGenMode] = useState<"range" | "custom">("range");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [selectedCategory, setSelectedCategory] =
    useState<PropertyCategory>("Residential");

  // Managing Agent & Shadow Owner State
  const [isManagedOnBehalf, setIsManagedOnBehalf] = useState(false);
  const [existingOwners, setExistingOwners] = useState<ExistingOwnerOption[]>(
    []
  );
  const [selectedExistingOwnerId, setSelectedExistingOwnerId] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [agencyFeePercent, setAgencyFeePercent] = useState(10);

  // Bulk Building Doors State
  const [buildingName, setBuildingName] = useState("");
  const [bulkLocation, setBulkLocation] = useState("");
  const [bulkSubType, setBulkSubType] = useState("Apartment");
  const [defaultRent, setDefaultRent] = useState<number>(15000);
  const [defaultDoorStatus, setDefaultDoorStatus] = useState<
    "occupied" | "vacant"
  >("occupied");
  const [bulkDescription, setBulkDescription] = useState("");

  // Door Generator Inputs
  const [doorPrefix, setDoorPrefix] = useState("A");
  const [doorStart, setDoorStart] = useState(1);
  const [doorEnd, setDoorEnd] = useState(8);
  const [customDoorList, setCustomDoorList] = useState("");
  const [doors, setDoors] = useState<BulkDoorRow[]>([]);

  // Image Upload Refs
  const imageUrlRef = useRef<string>("");
  const galleryUrlsRef = useRef<string[]>([]);
  const [, setTriggerRender] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    getManagedOwnersForSelector().then((list) => setExistingOwners(list));
  }, []);

  const removeGalleryImage = (indexToRemove: number) => {
    galleryUrlsRef.current = galleryUrlsRef.current.filter(
      (_, idx) => idx !== indexToRemove
    );
    setTriggerRender((p) => p + 1);
  };

  function generateDoorsFromRange() {
    if (doorEnd < doorStart) {
      setErrorMessage(
        "End door number must be greater than or equal to start number."
      );
      return;
    }
    if (doorEnd - doorStart + 1 > 100) {
      setErrorMessage("Generate up to 100 doors at once.");
      return;
    }
    setErrorMessage("");

    const generated: BulkDoorRow[] = [];
    for (let i = doorStart; i <= doorEnd; i++) {
      generated.push({
        id: crypto.randomUUID(),
        unitNumber: `${doorPrefix.trim()}${i}`,
        rentAmount: defaultRent || 0,
        status: defaultDoorStatus,
      });
    }
    setDoors(generated);
  }

  function generateDoorsFromCustomList() {
    const tokens = customDoorList
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length === 0) {
      setErrorMessage(
        "Enter comma-separated door numbers (e.g. G1, G2, 1A, 1B)."
      );
      return;
    }
    setErrorMessage("");

    const generated: BulkDoorRow[] = tokens.map((unitNumber) => ({
      id: crypto.randomUUID(),
      unitNumber,
      rentAmount: defaultRent || 0,
      status: defaultDoorStatus,
    }));
    setDoors(generated);
  }

  function addSingleBlankDoor() {
    setDoors((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        unitNumber: "",
        rentAmount: defaultRent || 0,
        status: defaultDoorStatus,
      },
    ]);
  }

  function updateDoorRow(id: string, patch: Partial<BulkDoorRow>) {
    setDoors((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  }

  function removeDoorRow(id: string) {
    setDoors((prev) => prev.filter((row) => row.id !== id));
  }

  function setAllDoorsStatus(status: "occupied" | "vacant") {
    setDoors((prev) => prev.map((row) => ({ ...row, status })));
  }

  function applyDefaultRentToAll() {
    setDoors((prev) =>
      prev.map((row) => ({ ...row, rentAmount: defaultRent || 0 }))
    );
  }

  async function handleSingleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmitting(true);
    setSuccessMessage("");
    setErrorMessage("");

    try {
      const formData = new FormData(e.currentTarget);

      formData.set("imageUrl", imageUrlRef.current);
      formData.set("isManagedOnBehalf", String(isManagedOnBehalf));
      formData.set("existingOwnerId", selectedExistingOwnerId);
      formData.set("ownerName", ownerName);
      formData.set("ownerPhone", ownerPhone);
      formData.set("ownerEmail", ownerEmail);
      formData.set("agencyFeePercent", String(agencyFeePercent));

      formData.delete("gallery");
      galleryUrlsRef.current.forEach((url) => {
        formData.append("gallery", url);
      });

      await createProperty(formData);

      setSuccessMessage("Property posted successfully!");
      imageUrlRef.current = "";
      galleryUrlsRef.current = [];
      setTriggerRender((prev) => prev + 1);
      formRef.current?.reset();
      setSelectedCategory("Residential");
      setIsManagedOnBehalf(false);
      setSelectedExistingOwnerId("");
      setOwnerName("");
      setOwnerPhone("");
      setOwnerEmail("");

      getManagedOwnersForSelector().then((list) => setExistingOwners(list));
      setTimeout(() => setSuccessMessage(""), 5000);
    } catch (error) {
      console.error("Property creation error:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to post property. Please check your inputs."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleBulkSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmitting(true);
    setSuccessMessage("");
    setErrorMessage("");

    try {
      const result = await bulkCreateProperties({
        buildingName,
        location: bulkLocation,
        category: selectedCategory,
        subType: bulkSubType,
        description: bulkDescription,
        imageUrl: imageUrlRef.current || undefined,
        gallery: galleryUrlsRef.current,
        isManagedOnBehalf,
        existingOwnerId: selectedExistingOwnerId || undefined,
        ownerName,
        ownerPhone,
        ownerEmail,
        agencyFeePercent,
        units: doors.map((d) => ({
          unitNumber: d.unitNumber,
          rentAmount: d.rentAmount,
          status: d.status,
        })),
      });

      setSuccessMessage(
        `Created ${result.count} units for ${buildingName}! Go to your dashboard to assign existing tenants.`
      );
      setDoors([]);
      setBuildingName("");
      setCustomDoorList("");
      imageUrlRef.current = "";
      galleryUrlsRef.current = [];
      setTriggerRender((prev) => prev + 1);

      getManagedOwnersForSelector().then((list) => setExistingOwners(list));
    } catch (error) {
      console.error("Bulk property creation error:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to create building units."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const renderAgentOwnerBlock = () => (
    <div className="p-3.5 sm:p-4 rounded-xl border border-amber-200 bg-amber-50/60 space-y-3">
      <label className="flex items-center justify-between gap-3 cursor-pointer">
        <div className="flex items-center gap-2.5">
          <input
            type="checkbox"
            checked={isManagedOnBehalf}
            onChange={(e) => {
              setIsManagedOnBehalf(e.target.checked);
              if (!e.target.checked) setSelectedExistingOwnerId("");
            }}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <div>
            <span className="block text-xs sm:text-sm font-bold text-slate-900">
              Agent Mode (Client Owner)
            </span>
            <span className="block text-[11px] text-slate-600">
              Link landlord by name &amp; M-Pesa phone
            </span>
          </div>
        </div>
        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
          Optional
        </span>
      </label>

      {isManagedOnBehalf && (
        <div className="pt-3 border-t border-amber-200/80 space-y-3">
          {existingOwners.length > 0 && (
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Existing Client Owner
              </label>
              <select
                value={selectedExistingOwnerId}
                onChange={(e) => setSelectedExistingOwnerId(e.target.value)}
                className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs sm:text-sm font-medium outline-none"
              >
                <option value="">+ Add New Property Owner Below</option>
                {existingOwners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.fullName}{" "}
                    {owner.phoneNumber ? `(${owner.phoneNumber})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!selectedExistingOwnerId && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Owner Name *
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  required={isManagedOnBehalf && !selectedExistingOwnerId}
                  placeholder="Jane Wanjiku"
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs sm:text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Owner Phone *
                </label>
                <input
                  type="tel"
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  required={
                    isManagedOnBehalf && !selectedExistingOwnerId && !ownerEmail
                  }
                  placeholder="0712345678"
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs sm:text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@example.com"
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs sm:text-sm outline-none"
                />
              </div>
            </div>
          )}

          <div className="max-w-[180px]">
            <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
              Agency Fee (%) *
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={agencyFeePercent}
              onChange={(e) => setAgencyFeePercent(Number(e.target.value))}
              required={isManagedOnBehalf}
              className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs sm:text-sm font-bold outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 bg-white rounded-xl shadow-xs border border-slate-200 mt-3 mb-16">
      {/* Compact Header + Segmented Mode Switcher */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <Link
            href="/mgmt/dashboard"
            className="text-xs font-medium text-slate-500 hover:text-blue-600 mb-1 inline-block"
          >
            &larr; Dashboard
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-800">
            Add Property
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setEntryMode("single");
              setErrorMessage("");
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              entryMode === "single"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Single Unit
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryMode("bulk");
              setErrorMessage("");
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              entryMode === "bulk"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            🏢 Bulk Building
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-xs sm:text-sm">
            {successMessage}
          </span>
          <Link
            href="/mgmt/dashboard"
            className="text-xs font-bold bg-emerald-600 text-white px-3 py-1.5 rounded-lg hover:bg-emerald-700"
          >
            Dashboard &rarr;
          </Link>
        </div>
      )}

      {errorMessage && (
        <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs sm:text-sm font-medium">
          {errorMessage}
        </div>
      )}

      {/* Cover Photo Block */}
      <div className="mb-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs sm:text-sm font-bold text-slate-700">
            {entryMode === "single"
              ? "Cover Photo *"
              : "Exterior Photo (Optional)"}
          </label>
          {imageUrlRef.current && (
            <button
              type="button"
              onClick={() => {
                imageUrlRef.current = "";
                setTriggerRender((p) => p + 1);
              }}
              className="text-xs font-bold text-rose-600 hover:text-rose-700"
            >
              Remove
            </button>
          )}
        </div>

        {imageUrlRef.current ? (
          <div className="relative w-full h-44 rounded-lg overflow-hidden border border-emerald-200">
            <img
              src={imageUrlRef.current}
              alt="Cover preview"
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <UploadDropzone
            endpoint="propertyImage"
            onClientUploadComplete={(res) => {
              if (res && res[0]) {
                imageUrlRef.current = res[0].url;
                setTriggerRender((p) => p + 1);
              }
            }}
            onUploadError={(e) => alert(`Upload failed: ${e.message}`)}
            className="ut-button:bg-blue-600 p-4 border-2 border-dashed border-slate-300 bg-white"
          />
        )}
      </div>

      {/* ================================================================
          MODE A: SINGLE PROPERTY FORM
         ================================================================ */}
      {entryMode === "single" ? (
        <form ref={formRef} onSubmit={handleSingleSubmit} className="space-y-4">
          {/* Collapsible Gallery Drawer */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGalleryDrawer((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between text-left"
            >
              <span className="text-xs sm:text-sm font-bold text-slate-700">
                📸 Interior Gallery Photos
              </span>
              <span className="text-xs font-bold text-slate-600 bg-white border border-slate-200 px-2.5 py-0.5 rounded-full">
                {galleryUrlsRef.current.length} added{" "}
                {showGalleryDrawer ? "▲" : "▼"}
              </span>
            </button>

            {showGalleryDrawer && (
              <div className="p-4 pt-0 border-t border-slate-200/70 space-y-3">
                {galleryUrlsRef.current.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-3">
                    {galleryUrlsRef.current.map((url, index) => (
                      <div
                        key={index}
                        className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 group"
                      >
                        <img
                          src={url}
                          alt={`Gallery ${index + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeGalleryImage(index)}
                          className="absolute inset-0 bg-red-600/80 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center font-bold text-xs transition-opacity"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <UploadDropzone
                  endpoint="propertyImage"
                  onClientUploadComplete={(res) => {
                    if (res && res.length > 0) {
                      const newUrls = res.map((r) => r.url);
                      galleryUrlsRef.current = [
                        ...galleryUrlsRef.current,
                        ...newUrls,
                      ];
                      setTriggerRender((p) => p + 1);
                    }
                  }}
                  onUploadError={(e) => alert(`Upload failed: ${e.message}`)}
                  className="ut-button:bg-slate-800 p-3 border-2 border-dashed border-slate-300 bg-white"
                />
              </div>
            )}
          </div>

          {renderAgentOwnerBlock()}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Property Title *
              </label>
              <input
                type="text"
                name="title"
                required
                placeholder="2-Bedroom Apartment"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Door #
              </label>
              <input
                type="text"
                name="unitNumber"
                placeholder="B4"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-blue-50/50 p-3.5 rounded-xl border border-blue-100">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-blue-900">
                Category *
              </label>
              <select
                name="category"
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(e.target.value as PropertyCategory)
                }
                className="w-full px-3 py-2 border border-blue-200 rounded-lg bg-white text-xs sm:text-sm text-slate-700 outline-none"
              >
                {getCategories().map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-blue-900">
                Type *
              </label>
              <select
                name="subType"
                required
                className="w-full px-3 py-2 border border-blue-200 rounded-lg bg-white text-xs sm:text-sm text-slate-700 outline-none"
              >
                {getSubTypesByCategory(selectedCategory).map((type) => (
                  <option key={type.id} value={type.name}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="col-span-2 sm:col-span-1 space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Location *
              </label>
              <input
                type="text"
                name="location"
                required
                placeholder="Kimbo, Ruiru"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Rent (Ksh) *
              </label>
              <input
                type="number"
                name="pricePerMonth"
                required
                placeholder="25000"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Status *
              </label>
              <select
                name="initialStatus"
                defaultValue="vacant"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-semibold text-slate-700 outline-none"
              >
                <option value="vacant">Vacant (Public)</option>
                <option value="occupied">Occupied (Private)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Description
            </label>
            <textarea
              name="description"
              rows={3}
              placeholder="Amenities, security, water availability..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !imageUrlRef.current}
            className={`w-full text-white font-bold py-3.5 px-4 rounded-xl text-sm shadow-xs transition-all ${
              isSubmitting || !imageUrlRef.current
                ? "bg-slate-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {isSubmitting ? "Publishing..." : "Publish Property"}
          </button>
        </form>
      ) : (
        /* ================================================================
           MODE B: BULK BUILDING DOORS GENERATOR
           ================================================================ */
        <form onSubmit={handleBulkSubmit} className="space-y-4">
          {renderAgentOwnerBlock()}

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              1. Building Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Building Name *
                </label>
                <input
                  type="text"
                  required
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                  placeholder="Sunrise Apartments"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Location *
                </label>
                <input
                  type="text"
                  required
                  value={bulkLocation}
                  onChange={(e) => setBulkLocation(e.target.value)}
                  placeholder="Kimbo, Ruiru"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Category
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    const cat = e.target.value as PropertyCategory;
                    setSelectedCategory(cat);
                    const types = getSubTypesByCategory(cat);
                    if (types[0]) setBulkSubType(types[0].name);
                  }}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm"
                >
                  {getCategories().map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Unit Type
                </label>
                <select
                  value={bulkSubType}
                  onChange={(e) => setBulkSubType(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm"
                >
                  {getSubTypesByCategory(selectedCategory).map((type) => (
                    <option key={type.id} value={type.name}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Default Rent *
                </label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min={1}
                    value={defaultRent}
                    onChange={(e) => setDefaultRent(Number(e.target.value))}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-bold"
                  />
                  {doors.length > 0 && (
                    <button
                      type="button"
                      onClick={applyDefaultRentToAll}
                      className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-[10px] font-bold shrink-0"
                    >
                      All
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Status
                </label>
                <select
                  value={defaultDoorStatus}
                  onChange={(e) =>
                    setDefaultDoorStatus(
                      e.target.value as "occupied" | "vacant"
                    )
                  }
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-semibold"
                >
                  <option value="occupied">Occupied</option>
                  <option value="vacant">Vacant</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Amenities (Optional)
              </label>
              <input
                type="text"
                value={bulkDescription}
                onChange={(e) => setBulkDescription(e.target.value)}
                placeholder="Borehole water, tokens, CCTV, parking"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm"
              />
            </div>
          </div>

          {/* Door Generator with Tab Switcher */}
          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-blue-950 uppercase tracking-wider">
                2. Generate Doors
              </h2>
              <div className="inline-flex rounded-lg bg-white p-0.5 border border-blue-200">
                <button
                  type="button"
                  onClick={() => setDoorGenMode("range")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                    doorGenMode === "range"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600"
                  }`}
                >
                  Range
                </button>
                <button
                  type="button"
                  onClick={() => setDoorGenMode("custom")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                    doorGenMode === "custom"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600"
                  }`}
                >
                  Custom List
                </button>
              </div>
            </div>

            {doorGenMode === "range" ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">
                      Prefix
                    </label>
                    <input
                      type="text"
                      value={doorPrefix}
                      onChange={(e) => setDoorPrefix(e.target.value)}
                      placeholder="A"
                      className="w-full px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg text-xs sm:text-sm font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">
                      From
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={doorStart}
                      onChange={(e) => setDoorStart(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">
                      To
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={doorEnd}
                      onChange={(e) => setDoorEnd(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg text-xs sm:text-sm"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={generateDoorsFromRange}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg"
                >
                  Generate {Math.max(0, doorEnd - doorStart + 1)} Doors
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={customDoorList}
                  onChange={(e) => setCustomDoorList(e.target.value)}
                  placeholder="G1, G2, 1A, 1B, 2A, 2B"
                  className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={generateDoorsFromCustomList}
                  className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg"
                >
                  Load Custom Doors
                </button>
              </div>
            )}
          </div>

          {/* Interactive Door Review */}
          {doors.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  3. Review Doors ({doors.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllDoorsStatus("occupied")}
                    className="text-[11px] font-bold px-2 py-1 rounded bg-emerald-100 text-emerald-800"
                  >
                    All Occupied
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllDoorsStatus("vacant")}
                    className="text-[11px] font-bold px-2 py-1 rounded bg-amber-100 text-amber-800"
                  >
                    All Vacant
                  </button>
                  <button
                    type="button"
                    onClick={addSingleBlankDoor}
                    className="text-[11px] font-bold px-2 py-1 rounded bg-blue-100 text-blue-800"
                  >
                    + Door
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500 font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Door #</th>
                      <th className="px-3 py-2">Rent (Ksh)</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">×</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doors.map((door) => (
                      <tr key={door.id}>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            required
                            value={door.unitNumber}
                            onChange={(e) =>
                              updateDoorRow(door.id, {
                                unitNumber: e.target.value,
                              })
                            }
                            className="w-20 px-2 py-1 border border-slate-300 rounded font-bold text-slate-800"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            required
                            min={1}
                            value={door.rentAmount}
                            onChange={(e) =>
                              updateDoorRow(door.id, {
                                rentAmount: Number(e.target.value),
                              })
                            }
                            className="w-28 px-2 py-1 border border-slate-300 rounded font-bold text-slate-800"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={door.status}
                            onChange={(e) =>
                              updateDoorRow(door.id, {
                                status: e.target.value as
                                  | "occupied"
                                  | "vacant",
                              })
                            }
                            className={`px-2 py-1 rounded-lg text-xs font-bold border ${
                              door.status === "occupied"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            <option value="occupied">Occupied</option>
                            <option value="vacant">Vacant</option>
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeDoorRow(door.id)}
                            className="text-slate-400 hover:text-rose-600 font-bold px-1.5"
                          >
                            &times;
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || doors.length === 0}
            className={`w-full text-white font-bold py-3.5 px-4 rounded-xl text-sm shadow-xs transition-all ${
              isSubmitting || doors.length === 0
                ? "bg-slate-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {isSubmitting
              ? "Creating Units..."
              : `Create ${doors.length} ${
                  doors.length === 1 ? "Unit" : "Units"
                }`}
          </button>
        </form>
      )}
    </div>
  );
}