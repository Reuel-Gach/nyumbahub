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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [selectedCategory, setSelectedCategory] =
    useState<PropertyCategory>("Residential");

  // Managing Agent & Shadow Owner State
  const [isManagedOnBehalf, setIsManagedOnBehalf] = useState(false);
  const [existingOwners, setExistingOwners] = useState<ExistingOwnerOption[]>([]);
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
  const [defaultDoorStatus, setDefaultDoorStatus] = useState<"occupied" | "vacant">("occupied");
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
      setErrorMessage("End door number must be greater than or equal to start number.");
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
      setErrorMessage("Enter comma-separated door numbers (e.g. G1, G2, 1A, 1B).");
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
        `Created ${result.count} units for ${buildingName}! Head to your dashboard to assign existing tenants.`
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

  // Reusable Owner & Agency Commission Block
  const renderAgentOwnerBlock = () => (
    <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/60 space-y-4">
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={isManagedOnBehalf}
          onChange={(e) => {
            setIsManagedOnBehalf(e.target.checked);
            if (!e.target.checked) setSelectedExistingOwnerId("");
          }}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <div>
          <span className="block text-sm font-bold text-slate-900">
            Managing on behalf of a property owner (Agent Mode)
          </span>
          <span className="block text-xs text-slate-600 mt-0.5">
            Link the landlord by name &amp; M-Pesa phone number—even before they sign up on NyumbaHub.
          </span>
        </div>
      </label>

      {isManagedOnBehalf && (
        <div className="pt-3 border-t border-amber-200/80 space-y-4">
          {existingOwners.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Select Existing Client Owner (Optional)
              </label>
              <select
                value={selectedExistingOwnerId}
                onChange={(e) => setSelectedExistingOwnerId(e.target.value)}
                className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="">+ Add New Property Owner Below</option>
                {existingOwners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.fullName} {owner.phoneNumber ? `(${owner.phoneNumber})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!selectedExistingOwnerId && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Owner Full Name *
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  required={isManagedOnBehalf && !selectedExistingOwnerId}
                  placeholder="e.g. Jane Wanjiku"
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Owner Phone (M-Pesa) *
                </label>
                <input
                  type="tel"
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  required={isManagedOnBehalf && !selectedExistingOwnerId && !ownerEmail}
                  placeholder="e.g. 0712345678"
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Owner Email (Optional)
                </label>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@example.com"
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          )}

          <div className="max-w-xs space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Agency Management Fee (%) *
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={agencyFeePercent}
              onChange={(e) => setAgencyFeePercent(Number(e.target.value))}
              required={isManagedOnBehalf}
              className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-xl shadow-sm border border-slate-100 mt-8 mb-20">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
        <div>
          <Link
            href="/mgmt/dashboard"
            className="text-xs font-bold text-slate-500 hover:text-blue-600 mb-1 inline-block"
          >
            &larr; Back to Management Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-slate-800">Add Properties &amp; Units</h1>
          <p className="text-sm text-slate-500 mt-1">
            Publish a single unit or onboard an entire multi-door apartment building at once.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => {
              setEntryMode("single");
              setErrorMessage("");
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              entryMode === "single"
                ? "bg-white text-slate-900 shadow-sm"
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
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              entryMode === "bulk"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            🏢 Bulk Building Doors
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="font-semibold text-sm">{successMessage}</span>
          <Link
            href="/mgmt/dashboard"
            className="text-xs font-bold bg-emerald-600 text-white px-3 py-1.5 rounded-lg hover:bg-emerald-700 w-fit"
          >
            Go to Dashboard &rarr;
          </Link>
        </div>
      )}

      {errorMessage && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-sm font-medium">
          {errorMessage}
        </div>
      )}

      {/* COVER IMAGE UPLOAD (Required for Single, Optional Exterior Photo for Bulk) */}
      <div className="mb-6 p-5 bg-slate-50 rounded-xl border border-slate-200">
        <label className="block text-sm font-bold text-slate-700 mb-1">
          {entryMode === "single"
            ? "Cover Photo *"
            : "Building Exterior Photo (Optional — shown on vacant units)"}
        </label>
        <p className="text-xs text-slate-500 mb-4">
          {entryMode === "single"
            ? "This is the main image tenants will see in the search results."
            : "Optional when onboarding occupied buildings; you can add photos anytime later."}
        </p>

        {imageUrlRef.current ? (
          <div className="relative w-full h-56 rounded-xl overflow-hidden border border-emerald-200 shadow-sm">
            <img
              src={imageUrlRef.current}
              alt="Cover preview"
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                imageUrlRef.current = "";
                setTriggerRender((p) => p + 1);
              }}
              className="absolute top-3 right-3 bg-red-500/90 hover:bg-red-600 text-white text-xs font-bold px-3 py-1.5 rounded-full backdrop-blur-sm transition-colors"
            >
              Remove
            </button>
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
            className="ut-button:bg-blue-600 p-6 border-2 border-dashed border-slate-300 bg-white hover:bg-slate-50 transition-colors"
          />
        )}
      </div>

      {/* ================================================================
          MODE A: SINGLE PROPERTY FORM
         ================================================================ */}
      {entryMode === "single" ? (
        <>
          <div className="mb-8 p-5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex justify-between items-end mb-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  Gallery Images
                </label>
                <p className="text-xs text-slate-500">
                  Add interior shots, the kitchen, bathroom, or parking.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-400 bg-slate-200 px-2 py-1 rounded-md">
                {galleryUrlsRef.current.length} added
              </span>
            </div>

            {galleryUrlsRef.current.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                {galleryUrlsRef.current.map((url, index) => (
                  <div
                    key={index}
                    className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 shadow-sm group"
                  >
                    <img
                      src={url}
                      alt={`Gallery ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeGalleryImage(index)}
                      className="absolute inset-0 bg-red-500/0 group-hover:bg-red-500/80 text-transparent group-hover:text-white flex items-center justify-center font-bold text-sm transition-all"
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
                  galleryUrlsRef.current = [...galleryUrlsRef.current, ...newUrls];
                  setTriggerRender((p) => p + 1);
                }
              }}
              onUploadError={(e) => alert(`Upload failed: ${e.message}`)}
              className="ut-button:bg-slate-800 p-4 border-2 border-dashed border-slate-300 bg-white"
            />
          </div>

          <form ref={formRef} onSubmit={handleSingleSubmit} className="space-y-6">
            {renderAgentOwnerBlock()}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  Property Title *
                </label>
                <input
                  type="text"
                  name="title"
                  required
                  placeholder="e.g. Modern 2-Bedroom in Kilimani"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  Door / Unit # (Optional)
                </label>
                <input
                  type="text"
                  name="unitNumber"
                  placeholder="e.g. B4"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-blue-50/50 p-4 rounded-xl border border-blue-100">
              <div className="space-y-2">
                <label className="block text-sm font-bold text-blue-900">
                  Category *
                </label>
                <select
                  name="category"
                  value={selectedCategory}
                  onChange={(e) =>
                    setSelectedCategory(e.target.value as PropertyCategory)
                  }
                  className="w-full px-4 py-2 border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all bg-white text-slate-700"
                >
                  {getCategories().map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-bold text-blue-900">
                  Property Type *
                </label>
                <select
                  name="subType"
                  required
                  className="w-full px-4 py-2 border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all bg-white text-slate-700"
                >
                  {getSubTypesByCategory(selectedCategory).map((type) => (
                    <option key={type.id} value={type.name}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  Location *
                </label>
                <input
                  type="text"
                  name="location"
                  required
                  placeholder="e.g. Ruiru, Kimbo"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  Monthly Rent (Ksh) *
                </label>
                <input
                  type="number"
                  name="pricePerMonth"
                  required
                  placeholder="e.g. 25000"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  Initial Status *
                </label>
                <select
                  name="initialStatus"
                  defaultValue="vacant"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-slate-700 font-medium"
                >
                  <option value="vacant">Vacant (List Publicly)</option>
                  <option value="occupied">Occupied (Private to Ledger)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                name="description"
                rows={4}
                placeholder="Describe the amenities, security, water availability..."
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              ></textarea>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !imageUrlRef.current}
              className={`w-full text-white font-bold py-4 px-4 rounded-xl shadow-sm transition-all
                ${
                  isSubmitting || !imageUrlRef.current
                    ? "bg-slate-400 cursor-not-allowed"
                    : "bg-blue-600 hover:bg-blue-700 hover:shadow-md"
                }`}
            >
              {isSubmitting ? "Posting Property..." : "Publish Property Listing"}
            </button>
          </form>
        </>
      ) : (
        /* ================================================================
           MODE B: BULK BUILDING DOORS GENERATOR
           ================================================================ */
        <form onSubmit={handleBulkSubmit} className="space-y-6">
          {renderAgentOwnerBlock()}

          {/* Building & Shared Specs */}
          <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              1. Building &amp; Standard Unit Details
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase">
                  Building / Plot Name *
                </label>
                <input
                  type="text"
                  required
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                  placeholder="e.g. Sunrise Apartments"
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase">
                  Location / Estate *
                </label>
                <input
                  type="text"
                  required
                  value={bulkLocation}
                  onChange={(e) => setBulkLocation(e.target.value)}
                  placeholder="e.g. Kimbo, Ruiru"
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase">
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                >
                  {getCategories().map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase">
                  Unit Type
                </label>
                <select
                  value={bulkSubType}
                  onChange={(e) => setBulkSubType(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                >
                  {getSubTypesByCategory(selectedCategory).map((type) => (
                    <option key={type.id} value={type.name}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase">
                  Default Rent (Ksh) *
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={defaultRent}
                    onChange={(e) => setDefaultRent(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm font-bold"
                  />
                  {doors.length > 0 && (
                    <button
                      type="button"
                      onClick={applyDefaultRentToAll}
                      title="Apply this rent to all rows below"
                      className="px-2.5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold whitespace-nowrap"
                    >
                      Apply All
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase">
                  Default Status
                </label>
                <select
                  value={defaultDoorStatus}
                  onChange={(e) =>
                    setDefaultDoorStatus(e.target.value as "occupied" | "vacant")
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm font-semibold"
                >
                  <option value="occupied">Occupied (Existing Tenants)</option>
                  <option value="vacant">Vacant (List Publicly)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 uppercase">
                Shared Amenities / Description (Optional)
              </label>
              <input
                type="text"
                value={bulkDescription}
                onChange={(e) => setBulkDescription(e.target.value)}
                placeholder="e.g. Borehole water, tokens, CCTV security, ample parking"
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg bg-white text-sm"
              />
            </div>
          </div>

          {/* Door Number Generator */}
          <div className="p-5 rounded-xl border border-blue-200 bg-blue-50/40 space-y-4">
            <h2 className="text-sm font-bold text-blue-950 uppercase tracking-wider">
              2. Generate Door Numbers
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Option 1: Number Range */}
              <div className="bg-white p-4 rounded-xl border border-blue-100 space-y-3">
                <p className="text-xs font-bold text-slate-700 uppercase">
                  Option A: Number Range (e.g. A1 to A12)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500">Prefix</label>
                    <input
                      type="text"
                      value={doorPrefix}
                      onChange={(e) => setDoorPrefix(e.target.value)}
                      placeholder="A"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500">From #</label>
                    <input
                      type="number"
                      min={1}
                      value={doorStart}
                      onChange={(e) => setDoorStart(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500">To #</label>
                    <input
                      type="number"
                      min={1}
                      value={doorEnd}
                      onChange={(e) => setDoorEnd(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={generateDoorsFromRange}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors"
                >
                  Generate Range ({Math.max(0, doorEnd - doorStart + 1)} Doors)
                </button>
              </div>

              {/* Option 2: Comma-Separated List */}
              <div className="bg-white p-4 rounded-xl border border-blue-100 space-y-3">
                <p className="text-xs font-bold text-slate-700 uppercase">
                  Option B: Custom Comma-Separated List
                </p>
                <div>
                  <label className="block text-[11px] text-slate-500">
                    Door Codes (separated by commas)
                  </label>
                  <input
                    type="text"
                    value={customDoorList}
                    onChange={(e) => setCustomDoorList(e.target.value)}
                    placeholder="G1, G2, 1A, 1B, 2A, 2B"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={generateDoorsFromCustomList}
                  className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors"
                >
                  Load Custom Door List
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Door Preview Table */}
          {doors.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-800">
                  3. Review Doors ({doors.length} units)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAllDoorsStatus("occupied")}
                    className="text-xs font-bold px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                  >
                    Mark All Occupied
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllDoorsStatus("vacant")}
                    className="text-xs font-bold px-2.5 py-1 rounded bg-amber-100 text-amber-800 hover:bg-amber-200"
                  >
                    Mark All Vacant
                  </button>
                  <button
                    type="button"
                    onClick={addSingleBlankDoor}
                    className="text-xs font-bold px-2.5 py-1 rounded bg-blue-100 text-blue-800 hover:bg-blue-200"
                  >
                    + Add Door
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5">Door #</th>
                      <th className="px-4 py-2.5">Monthly Rent (Ksh)</th>
                      <th className="px-4 py-2.5">Initial Status</th>
                      <th className="px-4 py-2.5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doors.map((door) => (
                      <tr key={door.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            required
                            value={door.unitNumber}
                            onChange={(e) =>
                              updateDoorRow(door.id, { unitNumber: e.target.value })
                            }
                            className="w-28 px-2.5 py-1 border border-slate-300 rounded font-bold text-slate-800"
                          />
                        </td>
                        <td className="px-4 py-2">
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
                            className="w-36 px-2.5 py-1 border border-slate-300 rounded font-bold text-slate-800"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <select
                            value={door.status}
                            onChange={(e) =>
                              updateDoorRow(door.id, {
                                status: e.target.value as "occupied" | "vacant",
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              door.status === "occupied"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            <option value="occupied">Occupied (Private)</option>
                            <option value="vacant">Vacant (Public)</option>
                          </select>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeDoorRow(door.id)}
                            className="text-slate-400 hover:text-rose-600 font-bold px-2 py-1"
                            title="Remove Door"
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
            className={`w-full text-white font-bold py-4 px-4 rounded-xl shadow-sm transition-all ${
              isSubmitting || doors.length === 0
                ? "bg-slate-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700 hover:shadow-md"
            }`}
          >
            {isSubmitting
              ? "Creating Building Units..."
              : `Create ${doors.length} Building ${doors.length === 1 ? "Unit" : "Units"}`}
          </button>
        </form>
      )}
    </div>
  );
}