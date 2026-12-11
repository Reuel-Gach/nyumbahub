"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Eye,
  EyeOff,
  Megaphone,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import {
  AdminDashboardData,
  adminDeleteProperty,
  adminDeleteUser,
  adminSendBroadcast,
  adminTogglePropertyAvailability,
  adminTogglePropertyVerified,
  adminUpdateUserRole,
  PlatformRole,
} from "@/lib/actions/admin";

type AdminTab = "overview" | "users" | "listings" | "ledger";

export default function AdminDashboardWorkspace({
  data,
}: {
  data: AdminDashboardData;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Users filters
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<
    "all" | PlatformRole | "shadow"
  >("all");

  // Listings filters
  const [listingSearch, setListingSearch] = useState("");
  const [listingFilter, setListingFilter] = useState<
    "all" | "verified" | "unverified" | "available" | "hidden"
  >("all");

  // Broadcast state
  const [audience, setAudience] = useState<"all" | "managers" | "tenants">(
    "all"
  );
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastLink, setBroadcastLink] = useState("/dashboard");

  const showFeedback = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleRoleChange = (userId: string, newRole: PlatformRole) => {
    startTransition(async () => {
      try {
        await adminUpdateUserRole(userId, newRole);
        showFeedback("success", `Updated user role to ${newRole.toUpperCase()}.`);
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to update role."
        );
      }
    });
  };

  const handleDeleteUser = (userId: string, fullName: string) => {
    if (
      !window.confirm(
        `Delete account for "${fullName}"? Any linked listings or leases owned by this user will also be affected.`
      )
    ) {
      return;
    }

    startTransition(async () => {
      try {
        await adminDeleteUser(userId);
        showFeedback("success", `Removed user "${fullName}".`);
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to delete user."
        );
      }
    });
  };

  const handleToggleVerified = (propertyId: string, nextVal: boolean) => {
    startTransition(async () => {
      try {
        await adminTogglePropertyVerified(propertyId, nextVal);
        showFeedback(
          "success",
          nextVal ? "Listing marked as Verified." : "Removed Verified badge."
        );
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to update verification."
        );
      }
    });
  };

  const handleToggleAvailability = (propertyId: string, nextVal: boolean) => {
    startTransition(async () => {
      try {
        await adminTogglePropertyAvailability(propertyId, nextVal);
        showFeedback(
          "success",
          nextVal
            ? "Listing published to Explore."
            : "Listing hidden from Explore."
        );
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to update visibility."
        );
      }
    });
  };

  const handleDeleteProperty = (propertyId: string, title: string) => {
    if (
      !window.confirm(
        `Permanently delete listing "${title}"? This cannot be undone.`
      )
    ) {
      return;
    }

    startTransition(async () => {
      try {
        await adminDeleteProperty(propertyId);
        showFeedback("success", `Deleted listing "${title}".`);
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to delete listing."
        );
      }
    });
  };

  const handleBroadcastSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await adminSendBroadcast({
          audience,
          title: broadcastTitle,
          message: broadcastMessage,
          link: broadcastLink,
        });
        setBroadcastTitle("");
        setBroadcastMessage("");
        showFeedback(
          "success",
          `Broadcast sent to ${res.recipientCount} active user(s) via Bell & Push.`
        );
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to send broadcast."
        );
      }
    });
  };

  // Filtered Users
  const filteredUsers = data.users.filter((u) => {
    const isShadow = !u.clerkId || u.clerkId.startsWith("pending_");
    if (roleFilter === "shadow" && !isShadow) return false;
    if (
      roleFilter !== "all" &&
      roleFilter !== "shadow" &&
      u.role !== roleFilter
    ) {
      return false;
    }

    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q) ||
        (u.phoneNumber || "").toLowerCase().includes(q) ||
        (u.agencyName || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Filtered Properties
  const filteredProperties = data.properties.filter((p) => {
    if (listingFilter === "verified" && !p.isVerified) return false;
    if (listingFilter === "unverified" && p.isVerified) return false;
    if (listingFilter === "available" && !p.isAvailable) return false;
    if (listingFilter === "hidden" && p.isAvailable) return false;

    if (listingSearch.trim()) {
      const q = listingSearch.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        (p.buildingName || "").toLowerCase().includes(q) ||
        (p.unitNumber || "").toLowerCase().includes(q) ||
        p.landlordName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const tabs: { id: AdminTab; label: string; badge?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "users", label: "Users", badge: data.stats.totalUsers },
    { id: "listings", label: "Listings", badge: data.stats.totalProperties },
    {
      id: "ledger",
      label: "Ledger & Disputes",
      badge: data.activeDisputes.length + data.stats.pendingPaymentsCount,
    },
  ];

  return (
    <div>
      {/* Toast Feedback Banner */}
      {toast && (
        <div
          className={`mb-4 px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Navigation Bar */}
      <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-2xs mb-5 flex overflow-x-auto gap-1.5 no-scrollbar">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all inline-flex items-center gap-1.5 ${
                isActive
                  ? "bg-indigo-600 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLATFORM OVERVIEW & BROADCAST */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* 2x2 / 4-col KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Total Users
                </span>
                <Users className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-slate-900">
                {data.stats.totalUsers}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {data.stats.landlordsCount} landlords • {data.stats.agentsCount}{" "}
                agents • {data.stats.tenantsCount} tenants
              </p>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Units &amp; Listings
                </span>
                <Building2 className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-slate-900">
                {data.stats.totalProperties}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {data.stats.availableProperties} vacant •{" "}
                <span className="text-emerald-700 font-semibold">
                  {data.stats.verifiedProperties} verified
                </span>
              </p>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Verified Rent
                </span>
                <Wallet className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-emerald-700">
                Ksh {data.stats.verifiedRentVolume.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {data.stats.activeLeasesCount} active leases •{" "}
                {data.stats.pendingPaymentsCount} pending review
              </p>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Ops &amp; Disputes
                </span>
                <ShieldAlert className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-slate-900">
                {data.activeDisputes.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {data.stats.openTicketsCount} open repairs •{" "}
                {data.stats.pendingToursCount} pending tours
              </p>
            </div>
          </div>

          {/* Platform Broadcast Dispatcher */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="bg-indigo-50/70 border-b border-indigo-100 px-4 sm:px-6 py-3.5 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-600 shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Platform Announcement &amp; Push Broadcast
                </h2>
                <p className="text-xs text-slate-500">
                  Sends an instant in-app bell alert and phone lock-screen push
                  to all claimed accounts in the selected group.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleBroadcastSubmit}
              className="p-4 sm:p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Target Audience
                  </label>
                  <select
                    value={audience}
                    onChange={(e) =>
                      setAudience(
                        e.target.value as "all" | "managers" | "tenants"
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Active Users</option>
                    <option value="managers">
                      Landlords &amp; Property Agents
                    </option>
                    <option value="tenants">Tenants &amp; House Hunters</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Headline
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    placeholder="e.g., M-Pesa Auto-Receipts Live"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Deep Link Route
                  </label>
                  <input
                    type="text"
                    value={broadcastLink}
                    onChange={(e) => setBroadcastLink(e.target.value)}
                    placeholder="/dashboard"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Message Body
                </label>
                <textarea
                  rows={2}
                  required
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  placeholder="Write a concise update for users..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-2xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isPending ? "Broadcasting..." : "Send Platform Broadcast"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: USERS & ROLE DIRECTORY */}
      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "admin", label: "Admins" },
                  { id: "landlord", label: "Landlords" },
                  { id: "agent", label: "Agents" },
                  { id: "tenant", label: "Tenants" },
                  {
                    id: "shadow",
                    label: `Shadow (${data.stats.shadowProfilesCount})`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setRoleFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    roleFilter === pill.id
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, phone..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
            {filteredUsers.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No user accounts match your filter.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const isShadow =
                  !u.clerkId || u.clerkId.startsWith("pending_");
                const isSelf = u.id === data.currentAdminId;

                return (
                  <div
                    key={u.id}
                    className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-slate-900 text-sm sm:text-base">
                          {u.fullName}
                        </p>
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-700">
                            YOU
                          </span>
                        )}
                        {isShadow && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            Unclaimed Shadow{u.claimCode ? ` • ${u.claimCode}` : ""}
                          </span>
                        )}
                        {u.agencyName && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                            🏢 {u.agencyName}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                        <span>{u.email}</span>
                        {(u.phoneNumber || u.phone) && (
                          <span>📞 {u.phoneNumber || u.phone}</span>
                        )}
                        <span>
                          Joined{" "}
                          {new Date(u.createdAt).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] font-semibold text-slate-600">
                        <span>{u.ownedPropertiesCount} owned units</span>
                        <span>•</span>
                        <span>{u.managedPropertiesCount} agent units</span>
                        <span>•</span>
                        <span>{u.activeLeasesCount} active leases</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                      <select
                        aria-label={`Role for ${u.fullName}`}
                        disabled={isPending || isSelf}
                        value={u.role}
                        onChange={(e) =>
                          handleRoleChange(u.id, e.target.value as PlatformRole)
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                      >
                        <option value="tenant">Tenant</option>
                        <option value="landlord">Landlord</option>
                        <option value="agent">Agent</option>
                        <option value="admin">Admin</option>
                      </select>

                      {!isSelf && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteUser(u.id, u.fullName)}
                          title="Delete user"
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LISTINGS MODERATION & VERIFICATION */}
      {activeTab === "listings" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "unverified", label: "Needs Review" },
                  { id: "verified", label: "Verified" },
                  { id: "available", label: "Live on Explore" },
                  { id: "hidden", label: "Occupied / Hidden" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setListingFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    listingFilter === pill.id
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={listingSearch}
                onChange={(e) => setListingSearch(e.target.value)}
                placeholder="Search property, location, owner..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
            {filteredProperties.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No properties match your filter.
              </div>
            ) : (
              filteredProperties.map((prop) => {
                const displayUnit = prop.buildingName
                  ? `${prop.buildingName}${
                      prop.unitNumber ? ` • Door ${prop.unitNumber}` : ""
                    }`
                  : prop.title;

                return (
                  <div
                    key={prop.id}
                    className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/properties/${prop.id}`}
                          className="font-bold text-slate-900 hover:text-blue-600 text-sm sm:text-base"
                        >
                          {displayUnit}
                        </Link>

                        {prop.isVerified ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <BadgeCheck className="w-3 h-3" />
                            Verified
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Unverified
                          </span>
                        )}

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            prop.isAvailable
                              ? "bg-blue-50 text-blue-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {prop.isAvailable ? "Public" : "Hidden / Occupied"}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 mt-1">
                        📍 {prop.location} •{" "}
                        <strong className="text-slate-800">
                          Ksh {prop.pricePerMonth.toLocaleString()}/mo
                        </strong>{" "}
                        • {prop.category} ({prop.subType})
                      </p>

                      <p className="text-[11px] text-slate-500 mt-1">
                        Owner: <strong>{prop.landlordName}</strong> (
                        {prop.landlordEmail})
                        {prop.agentName
                          ? ` • Agent: ${prop.agentName}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleToggleVerified(prop.id, !prop.isVerified)
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                          prop.isVerified
                            ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                            : "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                        }`}
                      >
                        <BadgeCheck className="w-3.5 h-3.5" />
                        <span>
                          {prop.isVerified ? "Unverify" : "Verify Listing"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleToggleAvailability(prop.id, !prop.isAvailable)
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
                      >
                        {prop.isAvailable ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hide</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleDeleteProperty(prop.id, displayUnit)
                        }
                        title="Delete listing"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: GLOBAL LEDGER & LEASE DISPUTES */}
      {activeTab === "ledger" && (
        <div className="space-y-6">
          {/* Active Notices & Lease Disputes */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="bg-amber-50/70 border-b border-amber-100 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Active Termination &amp; Eviction Notices
                </h2>
              </div>
              <span className="text-xs font-bold text-amber-800 bg-white px-2.5 py-0.5 rounded-full border border-amber-200">
                {data.activeDisputes.length} active
              </span>
            </div>

            {data.activeDisputes.length === 0 ? (
              <div className="py-8 text-center text-xs sm:text-sm text-slate-500">
                No active eviction or early-termination notices on the platform.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.activeDisputes.map((d) => (
                  <div
                    key={d.leaseId}
                    className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {d.buildingName
                            ? `${d.buildingName}${
                                d.unitNumber ? ` • Door ${d.unitNumber}` : ""
                              }`
                            : d.propertyTitle}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-700">
                          {d.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Tenant: <strong>{d.tenantName}</strong>
                        {d.tenantPhone ? ` (${d.tenantPhone})` : ""} • Owner:{" "}
                        <strong>{d.landlordName}</strong>
                      </p>
                      {d.terminationReason && (
                        <p className="text-xs italic text-slate-500 mt-1">
                          Reason: &ldquo;{d.terminationReason}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="text-xs text-slate-500 shrink-0">
                      Move-out:{" "}
                      <strong className="text-slate-800">
                        {d.moveOutDate
                          ? new Date(d.moveOutDate).toLocaleDateString("en-GB")
                          : "TBD"}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Global Recent Payments Feed */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Recent Platform Payments Audit
              </h2>
              <span className="text-xs font-bold text-slate-600">
                Latest {data.recentPayments.length} records
              </span>
            </div>

            {data.recentPayments.length === 0 ? (
              <div className="py-8 text-center text-xs sm:text-sm text-slate-500">
                No payment transactions recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentPayments.map((pay) => (
                  <div
                    key={pay.id}
                    className="p-4 sm:px-6 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-slate-900 text-sm">
                          Ksh {pay.amountPaid.toLocaleString()}
                        </span>
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {pay.paymentMethod}
                        </span>
                        {pay.referenceNumber && (
                          <span className="text-[11px] font-mono text-slate-500">
                            Ref: {pay.referenceNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {pay.tenantName} &rarr; {pay.landlordName} •{" "}
                        {pay.buildingName
                          ? `${pay.buildingName}${
                              pay.unitNumber ? ` (${pay.unitNumber})` : ""
                            }`
                          : pay.propertyTitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-slate-400">
                        {new Date(pay.paymentDate).toLocaleDateString("en-GB")}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          pay.status === "completed"
                            ? "bg-emerald-100 text-emerald-800"
                            : pay.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {pay.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}