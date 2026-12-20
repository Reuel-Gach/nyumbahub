"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  updateProperty,
  expandBuildingDoors,
} from "../lib/actions/properties";
import { UploadDropzone } from "../utils/uploadthing";
import {
  getCategories,
  getSubTypesByCategory,
  PropertyCategory,
} from "../lib/constants/propertyTypes";
import ProgressButton, { ProgressButtonStatus } from "./ProgressButton";

export interface SiblingBuildingUnit {
  id: string;
  unitNumber: string | null;
  title: string;
  pricePerMonth: number;
  isAvailable: boolean;
}

interface BulkDoorRow {
  id: string;
  unitNumber: string;
  rentAmount: number;
  status: "vacant" | "occupied";
}

interface EditPropertyFormProps {
  property: {
    id: string;
    title: string;
    buildingName?: string | null;
    unitNumber?: string | null;
    location: string;
    pricePerMonth: number;
    description: string | null;
    imageUrl: string | null;
    gallery?: string[] | null;
    category: string | null;
    subType: string | null;
    isAvailable: boolean;
    agentId?: string | null;
    agencyFeePercent?: number | null;
  };
  siblingUnits?: SiblingBuildingUnit[];
}

export default function EditPropertyForm({
  property,
  siblingUnits = [],
}: EditPropertyFormProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"details" | "doors">("details");
  const [detailsStatus, setDetailsStatus] =
    useState<ProgressButtonStatus>("idle");
  const [doorsStatus, setDoorsStatus] = useState<ProgressButtonStatus>("idle");
  const detailsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doorsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showGalleryDrawer, setShowGalleryDrawer] = useState(
    Boolean(property.gallery && property.gallery.length > 0)
  );
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<PropertyCategory>(
    (property.category as PropertyCategory) || "Residential"
  );

  // Images
  const imageUrlRef = useRef<string>(property.imageUrl || "");
  const galleryUrlsRef = useRef<string[]>(property.gallery || []);
  const [, setTriggerRender] = useState(0);

  // Bulk Building Doors State
  const [buildingName, setBuildingName] = useState(
    property.buildingName || ""
  );
  const [sourceUnitNumber, setSourceUnitNumber] = useState(
    property.unitNumber || ""
  );
  const [defaultRent, setDefaultRent] = useState<number>(
    property.pricePerMonth
  );
  const [defaultStatus, setDefaultStatus] = useState<"vacant" | "occupied">(
    "vacant"
  );
  const [doorGenMode, setDoorGenMode] = useState<"range" | "custom">("range");
  const [doorPrefix, setDoorPrefix] = useState("A");
  const [doorStart, setDoorStart] = useState(2);
  const [doorEnd, setDoorEnd] = useState(6);
  const [customDoorList, setCustomDoorList] = useState("");
  const [doors, setDoors] = useState<BulkDoorRow[]>([]);

  useEffect(() => {
    return () => {
      if (detailsTimerRef.current) clearTimeout(detailsTimerRef.current);
      if (doorsTimerRef.current) clearTimeout(doorsTimerRef.current);
    };
  }, []);

  const removeGalleryImage = (indexToRemove: number) => {
    galleryUrlsRef.current = galleryUrlsRef.current.filter(
      (_, idx) => idx !== indexToRemove
    );
    setTriggerRender((p) => p + 1);
  };

  function generateDoorsFromRange() {
    if (doorEnd < doorStart) {
      setFeedbackMsg({
        type: "error",
        text: "End door number must be greater than or equal to start number.",
      });
      return;
    }
    if (doorEnd - doorStart + 1 > 100) {
      setFeedbackMsg({
        type: "error",
        text: "Generate up to 100 doors at once.",
      });
      return;
    }
    setFeedbackMsg(null);

    const generated: BulkDoorRow[] = [];
    for (let i = doorStart; i <= doorEnd; i++) {
      generated.push({
        id: crypto.randomUUID(),
        unitNumber: `${doorPrefix.trim()}${i}`,
        rentAmount: defaultRent || property.pricePerMonth,
        status: defaultStatus,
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
      setFeedbackMsg({
        type: "error",
        text: "Enter comma-separated door numbers (e.g. A2, A3, B1, B2).",
      });
      return;
    }
    setFeedbackMsg(null);

    setDoors(
      tokens.map((unitNumber) => ({
        id: crypto.randomUUID(),
        unitNumber,
        rentAmount: defaultRent || property.pricePerMonth,
        status: defaultStatus,
      }))
    );
  }

  function addSingleBlankDoor() {
    setDoors((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        unitNumber: "",
        rentAmount: defaultRent || property.pricePerMonth,
        status: defaultStatus,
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

  async function handleUpdateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (detailsTimerRef.current) clearTimeout(detailsTimerRef.current);

    setDetailsStatus("loading");
    setFeedbackMsg(null);

    try {
      const formData = new FormData(e.currentTarget);
      formData.set("imageUrl", imageUrlRef.current);
      formData.set("hasGalleryField", "true");
      formData.delete("gallery");
      galleryUrlsRef.current.forEach((url) => formData.append("gallery", url));

      await updateProperty(property.id, formData);

      setDetailsStatus("success");
      router.refresh();

      detailsTimerRef.current = setTimeout(() => {
        router.push("/mgmt/dashboard");
      }, 700);
    } catch (error) {
      console.error("Update error:", error);
      setFeedbackMsg({
        type: "error",
        text: "Failed to update property. Please check your inputs.",
      });
      setDetailsStatus("error");

      detailsTimerRef.current = setTimeout(() => {
        setDetailsStatus("idle");
      }, 2400);
    }
  }

  async function handleExpandDoorsSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (doorsTimerRef.current) clearTimeout(doorsTimerRef.current);

    setDoorsStatus("loading");
    setFeedbackMsg(null);

    try {
      const res = await expandBuildingDoors({
        sourcePropertyId: property.id,
        buildingName,
        sourceUnitNumber,
        units: doors.map((d) => ({
          unitNumber: d.unitNumber,
          rentAmount: d.rentAmount,
          status: d.status,
        })),
      });

      setDoors([]);
      setCustomDoorList("");
      setFeedbackMsg({
        type: "success",
        text: `Added ${res.count} new doors to ${buildingName}!`,
      });
      setDoorsStatus("success");
      router.refresh();

      doorsTimerRef.current = setTimeout(() => {
        setDoorsStatus("idle");
      }, 2200);
    } catch (error) {
      console.error("Expand doors error:", error);
      setFeedbackMsg({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Failed to add building doors.",
      });
      setDoorsStatus("error");

      doorsTimerRef.current = setTimeout(() => {
        setDoorsStatus("idle");
      }, 2400);
    }
  }

  return (
    <div className="space-y-4">
      {/* Segmented Workspace Tabs */}
      <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 border border-slate-200">
        <button
          type="button"
          onClick={() => {
            setActiveTab("details");
            setFeedbackMsg(null);
          }}
          className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all ${
            activeTab === "details"
              ? "bg-white text-slate-900 shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Unit Details
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("doors");
            setFeedbackMsg(null);
          }}
          className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
            activeTab === "doors"
              ? "bg-blue-600 text-white shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <span>🏢 Add Building Doors</span>
          {siblingUnits.length > 0 && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                activeTab === "doors"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              +{siblingUnits.length}
            </span>
          )}
        </button>
      </div>

      {feedbackMsg && (
        <div
          className={`p-3 rounded-xl text-xs sm:text-sm font-semibold border flex items-center justify-between gap-2 ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          <span>{feedbackMsg.text}</span>
          {feedbackMsg.type === "success" && (
            <Link
              href="/mgmt/dashboard"
              className="px-2.5 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg shrink-0"
            >
              Dashboard &rarr;
            </Link>
          )}
        </div>
      )}

      {/* ================================================================
          TAB 1: EDIT SINGLE UNIT DETAILS
         ================================================================ */}
      {activeTab === "details" ? (
        <form onSubmit={handleUpdateSubmit} className="space-y-4">
          {/* Cover Photo */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs sm:text-sm font-bold text-slate-700">
                Cover Photo *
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
                  Change Photo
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

          {/* Collapsible Interior Gallery Drawer */}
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
                {galleryUrlsRef.current.length} photos{" "}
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
                          className="absolute inset-0 bg-rose-600/80 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center font-bold text-xs transition-opacity"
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

          <input type="hidden" name="imageUrl" value={imageUrlRef.current} />

          {/* Title + Building + Door */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Listing Title *
            </label>
            <input
              type="text"
              name="title"
              defaultValue={property.title}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Building / Court Name
              </label>
              <input
                type="text"
                name="buildingName"
                defaultValue={property.buildingName || ""}
                placeholder="e.g. Sunrise Apartments"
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
                defaultValue={property.unitNumber || ""}
                placeholder="A1"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Category & SubType */}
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
                className="w-full px-3 py-2 border border-blue-200 rounded-lg bg-white text-xs sm:text-sm"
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
                defaultValue={property.subType || ""}
                required
                className="w-full px-3 py-2 border border-blue-200 rounded-lg bg-white text-xs sm:text-sm"
              >
                {getSubTypesByCategory(selectedCategory).map((type) => (
                  <option key={type.id} value={type.name}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Location, Rent & Availability */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="col-span-2 sm:col-span-1 space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Location *
              </label>
              <input
                type="text"
                name="location"
                defaultValue={property.location}
                required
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
                defaultValue={property.pricePerMonth}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Status
              </label>
              <select
                name="status"
                defaultValue={property.isAvailable ? "vacant" : "occupied"}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-semibold text-slate-700 outline-none"
              >
                <option value="vacant">Vacant (Public)</option>
                <option value="occupied">Occupied (Private)</option>
              </select>
            </div>
          </div>

          {property.agentId && (
            <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 flex items-center justify-between gap-3">
              <label className="text-xs sm:text-sm font-bold text-amber-900">
                Agency Management Fee (%)
              </label>
              <input
                type="number"
                name="agencyFeePercent"
                min={0}
                max={100}
                defaultValue={property.agencyFeePercent ?? 10}
                className="w-24 px-3 py-1.5 border border-amber-300 rounded-lg bg-white text-xs sm:text-sm font-bold text-right"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Description
            </label>
            <textarea
              name="description"
              defaultValue={property.description || ""}
              rows={3}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              disabled={
                detailsStatus === "loading" || detailsStatus === "success"
              }
              onClick={() => router.push("/mgmt/dashboard")}
              className="flex-1 bg-white border border-slate-300 text-slate-700 font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm hover:bg-slate-50 transition-colors disabled:opacity-60"
            >
              Cancel
            </button>
            <ProgressButton
              status={detailsStatus}
              variant="primary"
              size="md"
              fullWidth={false}
              className="flex-1"
              disabled={!imageUrlRef.current}
              idleLabel="Save Changes"
              loadingLabel="Saving..."
              successLabel="Changes Saved"
              errorLabel="Update failed"
            />
          </div>
        </form>
      ) : (
        /* ================================================================
           TAB 2: BULK ADD MORE DOORS TO THIS BUILDING
           ================================================================ */
        <form onSubmit={handleExpandDoorsSubmit} className="space-y-4">
          {/* Existing Doors in Same Building */}
          {siblingUnits.length > 0 && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Existing Doors in {property.buildingName} (
                  {siblingUnits.length + 1})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-600 text-white">
                  {property.unitNumber || "Current"} (Editing)
                </span>
                {siblingUnits.map((unit) => (
                  <Link
                    key={unit.id}
                    href={`/mgmt/properties/${unit.id}/edit`}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                      unit.isAvailable
                        ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                        : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    {unit.unitNumber || unit.title} •{" "}
                    {unit.isAvailable ? "Vacant" : "Occupied"}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Building Grouping & Defaults */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              1. Building Grouping &amp; Defaults
            </h2>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Building Name *
                </label>
                <input
                  type="text"
                  required
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                  placeholder="Sunrise Apartments"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-semibold outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  This Door #
                </label>
                <input
                  type="text"
                  value={sourceUnitNumber}
                  onChange={(e) => setSourceUnitNumber(e.target.value)}
                  placeholder="A1"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-bold outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Default Rent (Ksh) *
                </label>
                <input
                  type="number"
                  min={1}
                  value={defaultRent}
                  onChange={(e) => setDefaultRent(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Default Status
                </label>
                <select
                  value={defaultStatus}
                  onChange={(e) =>
                    setDefaultStatus(e.target.value as "vacant" | "occupied")
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-semibold"
                >
                  <option value="vacant">Vacant (Public)</option>
                  <option value="occupied">Occupied (Private)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Door Generator */}
          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-blue-950 uppercase tracking-wider">
                2. Generate New Doors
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
                  placeholder="A2, A3, B1, B2, C1"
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

          {/* Review Generated Doors */}
          {doors.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  3. Review Doors ({doors.length})
                </span>
                <button
                  type="button"
                  onClick={addSingleBlankDoor}
                  className="text-[11px] font-bold px-2.5 py-1 rounded bg-blue-100 text-blue-800"
                >
                  + Add Row
                </button>
              </div>

              <div className="overflow-x-auto max-h-72">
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
                                  | "vacant"
                                  | "occupied",
                              })
                            }
                            className={`px-2 py-1 rounded-lg text-xs font-bold border ${
                              door.status === "occupied"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            <option value="vacant">Vacant</option>
                            <option value="occupied">Occupied</option>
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

          <ProgressButton
            status={doorsStatus}
            variant="primary"
            size="md"
            className="py-3"
            disabled={doors.length === 0 || !buildingName.trim()}
            idleLabel={`Create ${doors.length} Building ${
              doors.length === 1 ? "Door" : "Doors"
            }`}
            loadingLabel="Adding Doors..."
            successLabel="Doors Added!"
            errorLabel="Failed — retry"
          />
        </form>
      )}
    </div>
  );
}