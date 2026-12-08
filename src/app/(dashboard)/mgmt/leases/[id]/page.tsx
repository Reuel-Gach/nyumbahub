import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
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

export default async function LandlordLeasePage({ params }: { params: { id: string } }) {
  const clerkUser = await currentUser();
  if (!clerkUser) return notFound();

  const ownerUser = alias(users, "owner_user");
  const agentUser = alias(users, "agent_user");

  // 1. Fetch the specific lease with Tenant, Owner, and optional Managing Agent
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
      ownerEmail: ownerUser.email,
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

  // 2. Authorize either the Property Owner OR the assigned Managing Agent
  const loggedInUser = await db.select().from(users).where(eq(users.clerkId, clerkUser.id)).limit(1);
  const currentUserId = loggedInUser[0]?.id;

  const isOwner = currentUserId === lease.landlordId;
  const isAgent = Boolean(lease.agentId && currentUserId === lease.agentId);

  if (!isOwner && !isAgent) {
    return (
      <div className="p-10 text-center font-bold text-rose-600">
        Unauthorized access. This area is restricted to the property owner or assigned managing agent.
      </div>
    );
  }

  // True when the Landlord is viewing a lease actively managed by a third-party Agent
  const isDelegatedToAgent = Boolean(lease.agentId && lease.agentId !== currentUserId);
  const hasManagingAgent = Boolean(lease.agentId);
  const agentDisplayName = lease.agencyName || lease.agentName || "Managing Agent";

  // 3. Fetch Maintenance Tickets for this unit
  const tickets = await db
    .select()
    .from(maintenanceTickets)
    .where(eq(maintenanceTickets.propertyId, lease.propertyId))
    .orderBy(desc(maintenanceTickets.createdAt));

  // ==========================================
  // 4. PRODUCTION ANALYTICS & COMMISSION MATH
  // ==========================================
  const today = new Date();
  const startDate = new Date(lease.startDate);
  const endDate = lease.endDate ? new Date(lease.endDate) : null;
  const monthsElapsed = Math.max(
    0,
    (today.getFullYear() - startDate.getFullYear()) * 12 + (today.getMonth() - startDate.getMonth())
  );
  const totalRentPaid = monthsElapsed * lease.rentAmount;

  // Agency Fee & Net Owner Remittance Breakdown
  const feeRate = hasManagingAgent ? lease.agencyFeePercent : 0;
  const monthlyAgencyFee = Math.round(lease.rentAmount * (feeRate / 100));
  const monthlyNetOwnerPayout = lease.rentAmount - monthlyAgencyFee;

  // Dynamic Market Average
  const marketData = await db
    .select({ 
      avgRent: sql<number>`CAST(AVG(${properties.pricePerMonth}) AS INT)` 
    })
    .from(properties)
    .where(eq(properties.location, lease.propertyLocation));
  
  const localMarketAverage = marketData[0]?.avgRent || lease.rentAmount; 
  const rentPremiumPercent = localMarketAverage > 0 
    ? ((lease.rentAmount - localMarketAverage) / localMarketAverage) * 100 
    : 0;

  const estimatedValue = lease.rentAmount * 12 * 12;
  const annualNOI = monthlyNetOwnerPayout * 12 * 0.85;
  const capRate = estimatedValue > 0 ? (annualNOI / estimatedValue) * 100 : 0;
  const downPayment = estimatedValue * 0.20; 
  const cashOnCash = downPayment > 0 ? (annualNOI / downPayment) * 100 : 0; 

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-8">
      {/* HEADER */}
      <div className="mb-8">
        <Link href="/mgmt/dashboard" className="text-sm text-slate-500 hover:text-blue-600 flex items-center gap-1 mb-2 font-medium">
          &larr; Back to Management Dashboard
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold text-slate-900">{lease.propertyTitle}</h1>
              {hasManagingAgent && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  Managed by {agentDisplayName} ({feeRate}% Fee)
                </span>
              )}
            </div>
            <p className="text-slate-500 flex items-center gap-1 mt-1">📍 {lease.propertyLocation}</p>
          </div>
          <span className={`px-4 py-1.5 rounded-full text-sm font-bold tracking-wide uppercase border inline-block
            ${lease.status === 'active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}
          >
            {lease.status.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* MAIN INFO COLUMN */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Financial Performance & Commission Split */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <span className="text-lg">📊</span> Unit Financial Performance
              </h3>
              {isDelegatedToAgent && (
                <span className="text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-md">
                  Owner Remittance Statement
                </span>
              )}
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-100">
                  <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-1">Monthly Gross</p>
                  <p className="text-2xl font-black text-emerald-900">Ksh {lease.rentAmount.toLocaleString()}</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Est. Annual NOI</p>
                  <p className="text-2xl font-black text-slate-800">Ksh {Math.round(annualNOI).toLocaleString()}</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Collected To Date</p>
                  <p className="text-2xl font-black text-slate-800">Ksh {totalRentPaid.toLocaleString()}</p>
                </div>
              </div>

              {/* Agency Commission & Owner Payout Breakdown (Shown when managed by an Agent) */}
              {hasManagingAgent && (
                <div className="mb-8 p-4 rounded-xl bg-amber-50/70 border border-amber-200">
                  <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider mb-3">
                    Monthly Agency Commission &amp; Owner Payout Split
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div className="bg-white p-3 rounded-lg border border-amber-100">
                      <span className="block text-xs text-slate-500">Gross Rent</span>
                      <span className="font-bold text-slate-900 text-base">Ksh {lease.rentAmount.toLocaleString()}</span>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-amber-100">
                      <span className="block text-xs text-slate-500">Agency Fee ({feeRate}%)</span>
                      <span className="font-bold text-amber-700 text-base">- Ksh {monthlyAgencyFee.toLocaleString()}</span>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-emerald-200">
                      <span className="block text-xs text-emerald-700 font-semibold">Net Owner Payout</span>
                      <span className="font-black text-emerald-800 text-base">Ksh {monthlyNetOwnerPayout.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              )}

              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 pb-2 mb-4">Investment Metrics</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div>
                  <p className="text-sm text-slate-500 mb-0.5">Cap Rate</p>
                  <p className="font-bold text-xl text-slate-900">{capRate.toFixed(2)}%</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 mb-0.5">Cash on Cash</p>
                  <p className="font-bold text-xl text-slate-900">{cashOnCash.toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 mb-0.5">Market Premium</p>
                  <div className="flex items-center gap-2">
                    <p className={`font-bold text-xl ${rentPremiumPercent >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {rentPremiumPercent > 0 ? '+' : ''}{rentPremiumPercent.toFixed(1)}%
                    </p>
                    {rentPremiumPercent >= 0 ? (
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">ABOVE AVG</span>
                    ) : (
                      <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">BELOW AVG</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">Area Avg: Ksh {localMarketAverage.toLocaleString()}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Maintenance Tickets */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <span className="text-lg">🛠️</span> Maintenance Tickets
              </h3>
            </div>
            
            {tickets.length > 0 ? (
              <div className="divide-y divide-slate-100 p-6">
                {tickets.map(ticket => (
                  <div key={ticket.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-2 mb-2">
                      <div>
                        <h4 className="font-bold text-slate-800">{ticket.title}</h4>
                        <p className="text-xs font-medium text-slate-500 mt-0.5">
                          Submitted on {new Date(ticket.createdAt).toLocaleDateString('en-GB')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {ticket.priority === 'emergency' && (
                          <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider bg-rose-100 px-2 py-0.5 rounded-full">
                            Emergency
                          </span>
                        )}
                        {!isDelegatedToAgent ? (
                          <TicketStatusDropdown ticketId={ticket.id} currentStatus={ticket.status} />
                        ) : (
                          <span className="px-2.5 py-1 rounded-md text-xs font-bold uppercase bg-slate-100 text-slate-700">
                            {ticket.status.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 mt-2 bg-slate-50 p-3 rounded-lg border border-slate-100">{ticket.description}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-10 text-center text-slate-500">
                No active maintenance requests for this unit.
              </div>
            )}
          </div>
        </div>

        {/* SIDEBAR */}
        <div className="space-y-6">
          <div className="bg-slate-800 text-white p-6 rounded-xl shadow-lg border border-slate-700">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-700 pb-2 flex items-center gap-2">
              Active Contract
            </h2>
            <div className="space-y-3 mb-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-sm">Tenant</span>
                <span className="font-bold">{lease.tenantName}</span>
              </div>
              {hasManagingAgent && (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 text-sm">Property Owner</span>
                    <span className="font-semibold text-slate-200">{lease.ownerName || "Owner"}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 text-sm">Managing Agent</span>
                    <span className="font-semibold text-amber-300">{agentDisplayName}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-sm">Duration</span>
                <span className="font-bold">{lease.leaseDuration || "N/A"}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-sm">Expiry</span>
                <span className="font-bold text-emerald-400">{endDate ? endDate.toLocaleDateString('en-GB') : "Month-to-Month"}</span>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-900 mb-4 uppercase text-xs tracking-wider border-b border-slate-100 pb-2">Management Tools</h3>
            {!isDelegatedToAgent ? (
              <div className="space-y-3 flex flex-col">
                <Link
                  href="/mgmt/finances"
                  className="w-full text-left px-4 py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg text-sm font-bold transition-colors border border-slate-200 flex justify-between items-center"
                >
                  Log Rent Payment <span className="text-slate-400">&rarr;</span>
                </Link>
                <div className="mt-2 w-full">
                  <EvictionModal leaseId={lease.id} tenantName={lease.tenantName || "Tenant"} currentStatus={lease.status} />
                </div>
              </div>
            ) : (
              <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900 leading-relaxed">
                <strong>Agent-Managed Unit:</strong> Tenant notices, move-outs, and maintenance tickets are handled by <strong>{agentDisplayName}</strong>.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}