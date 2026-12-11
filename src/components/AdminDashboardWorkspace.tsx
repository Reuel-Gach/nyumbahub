"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  BarChart3,
  BellRing,
  Building2,
  CalendarClock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Megaphone,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import ActionMenu from "@/components/ActionMenu";
import {
  AdminChartsSection,
  AdminMarketDataSection,
} from "@/components/AdminChartsAndMarket";
import {
  AdminDashboardData,
  adminDeleteProperty,
  adminDeleteUser,
  adminSendBroadcast,
  adminTogglePropertyAvailability,
  adminUpdateTicketStatus,
  adminUpdateTourStatus,
  adminUpdateUserRole,
  PlatformRole,
} from "@/lib/actions/admin";

type AdminSection =
  | "overview"
  | "market"
  | "users"
  | "listings"
  | "ledger"
  | "operations";

export default function AdminDashboardWorkspace({
  data,
}: {
  data: AdminDashboardData;
}) {
  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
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
    "all" | "available" | "occupied"
  >("all");

  // Ledger sub-view
  const [ledgerSubTab, setLedgerSubTab] = useState<
    "leases" | "payments" | "remittances"
  >("leases");

  // Operations sub-view
  const [opsSubTab, setOpsSubTab] = useState<"tickets" | "tours">("tickets");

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

  const handleExportCsv = () => {
    const lines = [
      ["Section", "Title / Name", "Details", "Amount / Rent (KES)", "Status"].join(
        ","
      ),
      ...data.properties.map((p) =>
        [
          "Property",
          `"${(p.buildingName || p.title).replace(/"/g, '""')}"`,
          `"${p.location.replace(/"/g, '""')} (${p.subType})"`,
          p.pricePerMonth,
          p.isAvailable ? "Vacant" : "Occupied",
        ].join(",")
      ),
      ...data.leases.map((l) =>
        [
          "Lease",
          `"${l.tenantName.replace(/"/g, '""')}"`,
          `"${(l.buildingName || l.propertyTitle).replace(/"/g, '""')}"`,
          l.rentAmount,
          l.status,
        ].join(",")
      ),
      ...data.recentPayments.map((pay) =>
        [
          "Payment",
          `"${pay.tenantName.replace(/"/g, '""')}"`,
          `"${pay.paymentMethod} ${pay.referenceNumber || ""}"`,
          pay.amountPaid,
          pay.status,
        ].join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nyumbahub-platform-report-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showFeedback("success", "Exported platform CSV report.");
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

  const handleTicketStatusChange = (
    ticketId: string,
    status: "open" | "in_progress" | "resolved"
  ) => {
    startTransition(async () => {
      try {
        await adminUpdateTicketStatus(ticketId, status);
        showFeedback("success", `Ticket updated to ${status.replace("_", " ")}.`);
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to update ticket."
        );
      }
    });
  };

  const handleTourStatusChange = (
    tourId: string,
    status: "pending" | "approved" | "declined" | "completed"
  ) => {
    startTransition(async () => {
      try {
        await adminUpdateTourStatus(tourId, status);
        showFeedback("success", `Tour request marked ${status}.`);
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error ? err.message : "Failed to update tour."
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
    if (listingFilter === "available" && !p.isAvailable) return false;
    if (listingFilter === "occupied" && p.isAvailable) return false;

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

  const sections: {
    id: AdminSection;
    label: string;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview & Charts" },
    { id: "market", label: "Market Data" },
    { id: "users", label: "Users", badge: data.stats.totalUsers },
    { id: "listings", label: "Listings", badge: data.stats.totalProperties },
    {
      id: "ledger",
      label: "Leases & Ledger",
      badge: data.leases.length,
    },
    {
      id: "operations",
      label: "Repairs & Tours",
      badge: data.stats.openTicketsCount + data.stats.pendingToursCount,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top Workspace Control Bar: Section Selector + Admin ActionMenu Dropdown */}
      <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {/* Mobile Section Dropdown */}
        <div className="sm:hidden">
          <label htmlFor="admin-section-select" className="sr-only">
            Select Admin Section
          </label>
          <select
            id="admin-section-select"
            value={activeSection}
            onChange={(e) => setActiveSection(e.target.value as AdminSection)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.label}
                {typeof sec.badge === "number" ? ` (${sec.badge})` : ""}
              </option>
            ))}
          </select>
        </div>

        {/* Desktop Segmented Navigation */}
        <div className="hidden sm:flex flex-wrap items-center gap-1.5">
          {sections.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span>{sec.label}</span>
                {typeof sec.badge === "number" && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {sec.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Organized Admin Actions Dropdown Menu */}
        <div className="shrink-0">
          <ActionMenu
            label="Admin Controls"
            variant="dark"
            align="right"
            fullWidthMobile
            items={[
              {
                label: "Landlord & Agent Console",
                href: "/mgmt/dashboard",
                icon: "🏢",
                description: "Manage properties, leases & rent collection",
              },
              {
                label: "Tenant Portal View",
                href: "/tenant/dashboard",
                icon: "🏡",
                description: "Preview tenant rent ledger & tour requests",
              },
              {
                label: "Add Property / Building",
                href: "/mgmt/properties/new",
                icon: "➕",
                description: "Create single or multi-unit rental listing",
              },
              {
                label: "Management Finances",
                href: "/mgmt/finances",
                icon: "💳",
                description: "Monthly rent roll, utilities & remittances",
              },
              {
                label: "Public Explore Marketplace",
                href: "/",
                icon: "🌍",
                description: "View live public property catalog",
              },
            ]}
          >
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-2 font-bold text-slate-700 hover:bg-slate-100"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Export Platform CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection("market")}
              className="flex items-center gap-2 font-bold text-slate-700 hover:bg-slate-100"
            >
              <BarChart3 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>View Market Analytics</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection("overview");
                setTimeout(() => {
                  document
                    .getElementById("admin-broadcast-studio")
                    ?.scrollIntoView({ behavior: "smooth" });
                }, 80);
              }}
              className="flex items-center gap-2 font-bold text-slate-700 hover:bg-slate-100"
            >
              <BellRing className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Send Push Broadcast</span>
            </button>
          </ActionMenu>
        </div>
      </div>

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${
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

      {/* SECTION 1: OVERVIEW, CHARTS & BROADCAST */}
      {activeSection === "overview" && (
        <div className="space-y-5">
          {/* 4-Card Core KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setActiveSection("users")}
              className="text-left bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-2xs transition-colors"
            >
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
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("listings")}
              className="text-left bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-blue-300 shadow-2xs transition-colors"
            >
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
                {data.stats.occupiedProperties} occupied
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("ledger")}
              className="text-left bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-emerald-300 shadow-2xs transition-colors"
            >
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
                {data.stats.pendingPaymentsCount} pending
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("operations")}
              className="text-left bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-amber-300 shadow-2xs transition-colors"
            >
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Ops &amp; Notices
                </span>
                <ShieldAlert className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-slate-900">
                {data.stats.openTicketsCount +
                  data.stats.pendingToursCount +
                  data.stats.disputesCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {data.stats.openTicketsCount} repairs •{" "}
                {data.stats.pendingToursCount} tours •{" "}
                {data.stats.disputesCount} notices
              </p>
            </button>
          </div>

          {/* Interactive SVG Pie/Donut & Revenue Graphs */}
          <AdminChartsSection data={data} />

          {/* Platform Broadcast Dispatcher */}
          <div
            id="admin-broadcast-studio"
            className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
          >
            <div className="bg-indigo-50/70 border-b border-indigo-100 px-4 sm:px-6 py-3.5 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-600 shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Platform Announcement &amp; Push Broadcast
                </h2>
                <p className="text-xs text-slate-500">
                  Sends an instant in-app bell alert and phone lock-screen push
                  to all claimed accounts ({data.stats.pushDevicesCount} active
                  push device{data.stats.pushDevicesCount === 1 ? "" : "s"}).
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
                    <option value="all">
                      All Active Users ({data.stats.claimedUsersCount})
                    </option>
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

      {/* SECTION 2: MARKET DATA & ANALYTICS */}
      {activeSection === "market" && <AdminMarketDataSection data={data} />}

      {/* SECTION 3: USERS & ROLE DIRECTORY */}
      {activeSection === "users" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All (${data.stats.totalUsers})` },
                  { id: "admin", label: `Admins (${data.stats.adminsCount})` },
                  {
                    id: "landlord",
                    label: `Landlords (${data.stats.landlordsCount})`,
                  },
                  { id: "agent", label: `Agents (${data.stats.agentsCount})` },
                  {
                    id: "tenant",
                    label: `Tenants (${data.stats.tenantsCount})`,
                  },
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
                            Unclaimed Shadow
                            {u.claimCode ? ` • ${u.claimCode}` : ""}
                          </span>
                        )}
                        {u.hasPushEnabled && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                            🔔 Push Active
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

      {/* SECTION 4: LISTINGS & UNITS DIRECTORY */}
      {activeSection === "listings" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All (${data.stats.totalProperties})` },
                  {
                    id: "available",
                    label: `Vacant / Live (${data.stats.availableProperties})`,
                  },
                  {
                    id: "occupied",
                    label: `Occupied / Hidden (${data.stats.occupiedProperties})`,
                  },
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

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            prop.isAvailable
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {prop.isAvailable ? "Vacant / Public" : "Occupied / Hidden"}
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
                          ? ` • Agent: ${prop.agentName} (${prop.agencyFeePercent}%)`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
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

      {/* SECTION 5: LEASES, PAYMENTS & REMITTANCES LEDGER */}
      {activeSection === "ledger" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setLedgerSubTab("leases")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
                ledgerSubTab === "leases"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>All Leases ({data.leases.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setLedgerSubTab("payments")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
                ledgerSubTab === "payments"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Rent Payments ({data.recentPayments.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setLedgerSubTab("remittances")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
                ledgerSubTab === "remittances"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <span>Owner Remittances ({data.remittances.length})</span>
            </button>
          </div>

          {ledgerSubTab === "leases" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
              {data.leases.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-slate-500">
                  No leases created on the platform yet.
                </div>
              ) : (
                data.leases.map((l) => (
                  <div
                    key={l.id}
                    className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {l.buildingName
                            ? `${l.buildingName}${
                                l.unitNumber ? ` • Door ${l.unitNumber}` : ""
                              }`
                            : l.propertyTitle}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            l.status === "active"
                              ? "bg-emerald-100 text-emerald-800"
                              : [
                                  "eviction_notice",
                                  "move_out_pending",
                                  "early_termination_offered",
                                ].includes(l.status)
                              ? "bg-rose-100 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {l.status.replace(/_/g, " ")}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 mt-1">
                        Tenant: <strong>{l.tenantName}</strong>
                        {l.tenantPhone ? ` (${l.tenantPhone})` : ""} • Owner:{" "}
                        <strong>{l.landlordName}</strong>
                        {l.agentName ? ` • Agent: ${l.agentName}` : ""}
                      </p>

                      {l.terminationReason && (
                        <p className="text-xs italic text-rose-700 mt-1">
                          Notice reason: &ldquo;{l.terminationReason}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="sm:text-right shrink-0">
                      <span className="font-black text-blue-600 text-sm">
                        Ksh {l.rentAmount.toLocaleString()}/mo
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        Started{" "}
                        {new Date(l.startDate).toLocaleDateString("en-GB")}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {ledgerSubTab === "payments" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
              {data.recentPayments.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-slate-500">
                  No payment transactions recorded yet.
                </div>
              ) : (
                data.recentPayments.map((pay) => (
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
                ))
              )}
            </div>
          )}

          {ledgerSubTab === "remittances" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
              {data.remittances.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-slate-500">
                  No agent-to-owner remittances recorded yet.
                </div>
              ) : (
                data.remittances.map((rem) => (
                  <div
                    key={rem.id}
                    className="p-4 sm:px-6 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-slate-900 text-sm">
                          Ksh {rem.amount.toLocaleString()}
                        </span>
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {rem.paymentMethod}
                        </span>
                        {rem.periodLabel && (
                          <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                            {rem.periodLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Agent: <strong>{rem.agentName}</strong> &rarr; Owner:{" "}
                        <strong>{rem.landlordName}</strong>
                        {rem.propertyTitle ? ` • ${rem.propertyTitle}` : ""}
                      </p>
                    </div>

                    <span className="text-[11px] text-slate-400 shrink-0">
                      {new Date(rem.remittanceDate).toLocaleDateString("en-GB")}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 6: MAINTENANCE REPAIRS & VIEWING TOURS */}
      {activeSection === "operations" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setOpsSubTab("tickets")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
                opsSubTab === "tickets"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Maintenance Tickets ({data.tickets.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab("tours")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
                opsSubTab === "tours"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Tour Requests ({data.tours.length})</span>
            </button>
          </div>

          {opsSubTab === "tickets" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
              {data.tickets.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-slate-500">
                  No maintenance tickets logged across the platform.
                </div>
              ) : (
                data.tickets.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {t.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            t.priority === "emergency" || t.priority === "high"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {t.priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                        {t.description}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {t.buildingName
                          ? `${t.buildingName}${
                              t.unitNumber ? ` • Door ${t.unitNumber}` : ""
                            }`
                          : t.propertyTitle}{" "}
                        • Tenant: <strong>{t.tenantName}</strong> • Owner:{" "}
                        <strong>{t.landlordName}</strong>
                      </p>
                    </div>

                    <select
                      aria-label={`Status for ${t.title}`}
                      disabled={isPending}
                      value={t.status}
                      onChange={(e) =>
                        handleTicketStatusChange(
                          t.id,
                          e.target.value as "open" | "in_progress" | "resolved"
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 shrink-0"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          )}

          {opsSubTab === "tours" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
              {data.tours.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-slate-500">
                  No property viewing requests recorded yet.
                </div>
              ) : (
                data.tours.map((tr) => (
                  <div
                    key={tr.id}
                    className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/properties/${tr.propertyId}`}
                          className="font-bold text-slate-900 hover:text-blue-600 text-sm"
                        >
                          {tr.buildingName
                            ? `${tr.buildingName}${
                                tr.unitNumber ? ` • Door ${tr.unitNumber}` : ""
                              }`
                            : tr.propertyTitle}
                        </Link>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {new Date(tr.tourDate).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 mt-1">
                        Prospect: <strong>{tr.tenantName}</strong> (
                        {tr.tenantPhone} • {tr.tenantEmail}) • Manager:{" "}
                        <strong>{tr.landlordName}</strong>
                      </p>

                      {tr.message && (
                        <p className="text-xs italic text-slate-500 mt-0.5">
                          &ldquo;{tr.message}&rdquo;
                        </p>
                      )}
                    </div>

                    <select
                      aria-label={`Tour status for ${tr.tenantName}`}
                      disabled={isPending}
                      value={tr.status}
                      onChange={(e) =>
                        handleTourStatusChange(
                          tr.id,
                          e.target.value as
                            | "pending"
                            | "approved"
                            | "declined"
                            | "completed"
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 shrink-0"
                    >
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="declined">Declined</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}