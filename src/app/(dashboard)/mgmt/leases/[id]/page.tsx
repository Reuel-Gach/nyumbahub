import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { leases } from "@/db/schema/leases";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { eq, sql, desc } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { currentUser } from "@clerk/nextjs/server";
import EvictionModal from "@/components/EvictionModal";
import { maintenanceTickets } from "@/db/schema/maintenance_tickets";
import TicketStatusDropdown from "@/components/TicketStatusDropdown";
import ActionMenu from "@/components/ActionMenu";
import MgmtLeaseWorkspace from "@/components/MgmtLeaseWorkspace";

export default async function LandlordLeasePage({
  params,
}: {
  params: { id: string };
}) {
  const clerkUser = await currentUser();
  if (!clerkUser) return notFound();

  const ownerUser = alias(users, "owner_user");
  const agentUser = alias(users, "agent_user");

  const result = await db
    .select({
      id: leases.id,
      landlordId: leases.landlordId,
      agentId: leases.agentId,
      agencyFeePercent: leases.agencyFeePercent,
      status: leases.status,
      startDate: leases.startDate,
      endDate: leases.endDate,
      leaseDuration: leases.leaseDuration,
      rentAmount: leases.rentAmount,
      propertyId: properties.id,
      propertyTitle: properties.title,
      propertyLocation: properties.location,
      tenantName: users.fullName,
      tenantEmail: users.email,
      ownerName: ownerUser.fullName,
      agentName: agentUser.fullName,
      agencyName: agentUser.agencyName,
    })
    .from(leases)
    .innerJoin(properties, eq(leases.propertyId, properties.id))
    .innerJoin(users, eq(leases.tenantId, users.id))
    .leftJoin(ownerUser, eq(leases.landlordId, ownerUser.id))
    .leftJoin(agentUser, eq(leases.agentId, agentUser.id))
    .where(eq(leases.id, params.id))
    .limit(1);

  const lease = result[0];
  if (!lease) return notFound();

  const loggedInUser = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id))
    .limit(1);
  const currentUserId = loggedInUser[0]?.id;

  const isOwner = currentUserId === lease.landlordId;
  const isAgent = Boolean(lease.agentId && currentUserId === lease.agentId);

  if (isOwner && lease.agentId && !isAgent) {
    redirect("/mgmt/finances");
  }

  if (!isOwner && !isAgent) {
    return (
      <div className="p-10 text-center font-bold text-rose-600">
        Unauthorized access. This area is restricted to the active property
        manager.
      </div>
    );
  }

  const hasManagingAgent = Boolean(lease.agentId);
  const agentDisplayName =
    lease.agencyName || lease.agentName || "Managing Agent";

  const tickets = await db
    .select()
    .from(maintenanceTickets)
    .where(eq(maintenanceTickets.propertyId, lease.propertyId))
    .orderBy(desc(maintenanceTickets.createdAt));

  const openTicketsCount = tickets.filter(
    (t) => t.status !== "resolved"
  ).length;

  const today = new Date();
  const startDate = new Date(lease.startDate);
  const endDate = lease.endDate ? new Date(lease.endDate) : null;
  const monthsElapsed = Math.max(
    0,
    (today.getFullYear() - startDate.getFullYear()) * 12 +
      (today.getMonth() - startDate.getMonth())
  );
  const totalRentPaid = monthsElapsed * lease.rentAmount;

  const feeRate = hasManagingAgent ? lease.agencyFeePercent : 0;
  const monthlyAgencyFee = Math.round(lease.rentAmount * (feeRate / 100));
  const monthlyNetOwnerPayout = lease.rentAmount - monthlyAgencyFee;

  const marketData = await db
    .select({
      avgRent: sql<number>`CAST(AVG(${properties.pricePerMonth}) AS INT)`,
    })
    .from(properties)
    .where(eq(properties.location, lease.propertyLocation));

  const localMarketAverage = marketData[0]?.avgRent || lease.rentAmount;
  const rentPremiumPercent =
    localMarketAverage > 0
      ? ((lease.rentAmount - localMarketAverage) / localMarketAverage) * 100
      : 0;

  const estimatedValue = lease.rentAmount * 12 * 12;
  const annualNOI = monthlyNetOwnerPayout * 12 * 0.85;
  const capRate = estimatedValue > 0 ? (annualNOI / estimatedValue) * 100 : 0;
  const downPayment = estimatedValue * 0.2;
  const cashOnCash = downPayment > 0 ? (annualNOI / downPayment) * 100 : 0;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      <div className="mb-5">
        <Link
          href="/mgmt/dashboard"
          className="text-xs sm:text-sm text-slate-500 hover:text-blue-600 inline-flex items-center gap-1 mb-2 font-medium"
        >
          &larr; Dashboard
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                {lease.propertyTitle}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
                  lease.status === "active"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {lease.status.replace(/_/g, " ")}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              📍 {lease.propertyLocation} • 👤 {lease.tenantName}
              {hasManagingAgent ? ` • ${feeRate}% Fee` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/mgmt/finances"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-bold shadow-xs transition-colors inline-flex items-center gap-1.5"
            >
              <span>💳 Log Payment</span>
            </Link>

            <ActionMenu
              label="Actions"
              variant="secondary"
              align="auto"
              items={[
                {
                  label: "Finances & Ledger",
                  href: "/mgmt/finances",
                  icon: "📊",
                  description: "View payment history & utility sheet",
                },
                {
                  label: "Maintenance Hub",
                  href: "/mgmt/maintenance",
                  icon: "🛠️",
                  description: "All property repair requests",
                },
              ]}
            >
              <EvictionModal
                leaseId={lease.id}
                tenantName={lease.tenantName || "Tenant"}
                currentStatus={lease.status}
              />
            </ActionMenu>
          </div>
        </div>
      </div>

      <MgmtLeaseWorkspace
        openTicketsCount={openTicketsCount}
        financialsSection={
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-100">
                <p className="text-[10px] sm:text-xs font-bold text-emerald-700 uppercase tracking-wider">
                  Monthly Gross
                </p>
                <p className="text-lg sm:text-2xl font-black text-emerald-900 mt-0.5">
                  Ksh {lease.rentAmount.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Est. Annual NOI
                </p>
                <p className="text-lg sm:text-2xl font-black text-slate-800 mt-0.5">
                  Ksh {Math.round(annualNOI).toLocaleString()}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Collected To Date
                </p>
                <p className="text-lg sm:text-2xl font-black text-slate-800 mt-0.5">
                  Ksh {totalRentPaid.toLocaleString()}
                </p>
              </div>
            </div>

            {hasManagingAgent && (
              <div className="p-3.5 sm:p-4 rounded-xl bg-amber-50/70 border border-amber-200">
                <h4 className="text-[11px] font-bold text-amber-900 uppercase tracking-wider mb-2.5">
                  Commission &amp; Owner Split
                </h4>
                <div className="grid grid-cols-3 gap-2.5 text-xs sm:text-sm">
                  <div className="bg-white p-2.5 rounded-lg border border-amber-100">
                    <span className="block text-[11px] text-slate-500">
                      Gross
                    </span>
                    <span className="font-bold text-slate-900">
                      Ksh {lease.rentAmount.toLocaleString()}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-amber-100">
                    <span className="block text-[11px] text-slate-500">
                      Fee ({feeRate}%)
                    </span>
                    <span className="font-bold text-amber-700">
                      - Ksh {monthlyAgencyFee.toLocaleString()}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                    <span className="block text-[11px] text-emerald-700 font-semibold">
                      Net Owner
                    </span>
                    <span className="font-black text-emerald-800">
                      Ksh {monthlyNetOwnerPayout.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">
                  Cap Rate
                </p>
                <p className="font-black text-base sm:text-lg text-slate-900 mt-0.5">
                  {capRate.toFixed(2)}%
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">
                  Cash on Cash
                </p>
                <p className="font-black text-base sm:text-lg text-slate-900 mt-0.5">
                  {cashOnCash.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">
                  vs Area Avg
                </p>
                <p
                  className={`font-black text-base sm:text-lg mt-0.5 ${
                    rentPremiumPercent >= 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }`}
                >
                  {rentPremiumPercent > 0 ? "+" : ""}
                  {rentPremiumPercent.toFixed(1)}%
                </p>
                <p className="text-[10px] text-slate-400">
                  Avg Ksh {localMarketAverage.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        }
        contractSection={
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6">
            <h3 className="font-bold text-slate-800 text-sm sm:text-base mb-4 border-b border-slate-100 pb-3">
              📜 Lease Agreement Details
            </h3>

            <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm">
              <div>
                <span className="text-slate-500 block text-[11px] font-bold uppercase">
                  Tenant
                </span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {lease.tenantName}
                </span>
                <span className="text-slate-500 text-xs block truncate">
                  {lease.tenantEmail}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-[11px] font-bold uppercase">
                  Duration
                </span>
                <span className="font-bold text-blue-700 bg-blue-50 inline-block px-2 py-0.5 rounded border border-blue-100 mt-0.5">
                  {lease.leaseDuration || "Month-to-Month"}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-[11px] font-bold uppercase">
                  Start Date
                </span>
                <span className="font-bold text-slate-800 mt-0.5 block">
                  {startDate.toLocaleDateString("en-GB")}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-[11px] font-bold uppercase">
                  Expiry Date
                </span>
                <span className="font-bold text-emerald-700 mt-0.5 block">
                  {endDate
                    ? endDate.toLocaleDateString("en-GB")
                    : "Month-to-Month"}
                </span>
              </div>

              {hasManagingAgent && (
                <>
                  <div>
                    <span className="text-slate-500 block text-[11px] font-bold uppercase">
                      Property Owner
                    </span>
                    <span className="font-bold text-slate-800 mt-0.5 block">
                      {lease.ownerName || "Owner"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px] font-bold uppercase">
                      Managing Agent
                    </span>
                    <span className="font-bold text-amber-800 mt-0.5 block">
                      {agentDisplayName} ({feeRate}%)
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        }
        maintenanceSection={
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3.5 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                🛠️ Maintenance Tickets ({tickets.length})
              </h3>
            </div>

            {tickets.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {tickets.map((ticket) => (
                  <div key={ticket.id} className="p-4 sm:px-6 sm:py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm sm:text-base text-slate-800">
                            {ticket.title}
                          </h4>
                          {ticket.priority === "emergency" && (
                            <span className="text-[10px] font-bold text-rose-600 uppercase bg-rose-100 px-2 py-0.5 rounded-full">
                              Emergency
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Submitted{" "}
                          {new Date(ticket.createdAt).toLocaleDateString(
                            "en-GB"
                          )}
                        </p>
                      </div>
                      <TicketStatusDropdown
                        ticketId={ticket.id}
                        currentStatus={ticket.status}
                      />
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                      {ticket.description}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                No maintenance requests for this unit.
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}