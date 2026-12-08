import React from "react";
import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { eq, and, inArray, or, isNull } from "drizzle-orm";

import { db } from "../../../../db";
import { users } from "../../../../db/schema/users";
import { leases } from "../../../../db/schema/leases";
import { properties } from "../../../../db/schema/properties";
import { getLandlordProperties } from "../../../../lib/actions/properties";
import { getTenantDashboardData } from "../../../../lib/actions/tenant";
import { syncAndClaimClerkUser } from "../../../../lib/actions/shadow-users";
import PropertyActions from "../../../../components/PropertyActions";
import StatusDropdown from "../../../../components/StatusDropdown";
import TenantDashboardView from "../../../../components/TenantDashboardView";
import AssignTenantModal, {
  AssignableUnitOption,
} from "../../../../components/AssignTenantModal";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  // 1. Sync User & Automatically Claim Any Pre-Onboarded Shadow Profile
  let dbUser = await syncAndClaimClerkUser(clerkUser);

  // 2. Fetch owned OR agent-managed properties
  const myProperties = await getLandlordProperties();

  // 3. AUTO-UPGRADE (Self-Healing): Upgrade tenants who have properties, never overwrite "agent"
  if (myProperties.length > 0 && dbUser.role === "tenant") {
    const hasAgentManagedUnits = myProperties.some((p) => p.agentId === dbUser.id);
    const upgradedRole = hasAgentManagedUnits ? "agent" : "landlord";
    await db.update(users).set({ role: upgradedRole }).where(eq(users.id, dbUser.id));
    dbUser.role = upgradedRole;
  }

  // 4. ROLE-BASED REDIRECT
  if (dbUser.role !== "landlord" && dbUser.role !== "agent") {
    const tenantData = await getTenantDashboardData();
    return <TenantDashboardView tenantData={tenantData} />;
  }

  // ==========================================
  // 5. SPLIT DIRECTLY MANAGED VS. DELEGATED UNITS
  // ==========================================
  const isAgentRole = dbUser.role === "agent";

  // Units where this user is the active day-to-day manager (Agent or self-managing Owner)
  const directlyManagedProperties = myProperties.filter(
    (p) => p.agentId === dbUser.id || !p.agentId
  );

  // Units owned by this user but delegated to a Managing Agent
  const delegatedOwnerProperties = myProperties.filter(
    (p) => Boolean(p.agentId && p.agentId !== dbUser.id)
  );

  const hasOperationalUnits = directlyManagedProperties.length > 0;
  const isPurePassiveOwner =
    !isAgentRole && !hasOperationalUnits && delegatedOwnerProperties.length > 0;

  // Fetch active tenant leases ONLY for units this user directly manages
  const activeTenants = hasOperationalUnits
    ? await db
        .select({
          id: leases.id,
          propertyId: leases.propertyId,
          status: leases.status,
          rentAmount: leases.rentAmount,
          agentId: leases.agentId,
          agencyFeePercent: leases.agencyFeePercent,
          propertyTitle: properties.title,
          tenantName: users.fullName,
        })
        .from(leases)
        .innerJoin(properties, eq(leases.propertyId, properties.id))
        .innerJoin(users, eq(leases.tenantId, users.id))
        .where(
          and(
            or(
              eq(leases.agentId, dbUser.id),
              and(eq(leases.landlordId, dbUser.id), isNull(leases.agentId))
            ),
            inArray(leases.status, ["active", "move_out_pending", "eviction_notice"])
          )
        )
    : [];

  // Identify units without an active lease (both Vacant units & bulk-added Occupied units awaiting tenant entry)
  const leasedPropertyIds = new Set(activeTenants.map((l) => l.propertyId));
  const assignableUnits: AssignableUnitOption[] = directlyManagedProperties
    .filter((p) => !leasedPropertyIds.has(p.id))
    .map((p) => ({
      id: p.id,
      title: p.title,
      location: p.location,
      pricePerMonth: p.pricePerMonth,
      isAvailable: p.isAvailable,
    }));

  // Portfolio Metrics
  const totalUnits = myProperties.length;
  const vacantUnits = myProperties.filter((p) => p.isAvailable).length;
  const occupiedUnits = totalUnits - vacantUnits;

  const netOwnerMonthlyRent = delegatedOwnerProperties
    .filter((p) => !p.isAvailable)
    .reduce((sum, p) => {
      const gross = p.pricePerMonth || 0;
      const fee = Math.round(gross * ((p.agencyFeePercent || 0) / 100));
      return sum + (gross - fee);
    }, 0);

  const potentialRevenue = myProperties.reduce(
    (sum, p) => sum + (p.pricePerMonth || 0),
    0
  );

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 mt-4">
      {/* Dashboard Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-3xl font-bold text-slate-800">
              {isAgentRole
                ? "Agent Portfolio Console"
                : isPurePassiveOwner
                ? "Owner Portfolio & Remittances"
                : "Landlord Analytics"}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${
                isAgentRole
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-blue-50 text-blue-700 border-blue-200"
              }`}
            >
              {isAgentRole ? "Managing Agent" : "Property Owner"}
            </span>
          </div>
          <p className="text-slate-500 mt-1">
            {isAgentRole
              ? "Manage client properties, tenant leases, maintenance, and agency commissions."
              : isPurePassiveOwner
              ? "Track unit occupancy status, gross collections, and net agency payouts."
              : "Overview of your portfolio performance and managed units."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {assignableUnits.length > 0 && (
            <AssignTenantModal
              assignableUnits={assignableUnits}
              variant="header"
            />
          )}
          {hasOperationalUnits && (
            <>
              <Link
                href="/mgmt/maintenance"
                className="bg-amber-50 hover:bg-amber-100 text-amber-800 px-4 py-2.5 rounded-lg font-bold text-sm border border-amber-200 transition-colors shadow-sm flex items-center gap-2"
              >
                🛠️ Maintenance Hub
              </Link>
              <Link
                href="/mgmt/tours"
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-lg font-bold text-sm border border-slate-200 transition-colors shadow-sm flex items-center gap-2"
              >
                📅 Tours
              </Link>
            </>
          )}
          <Link
            href="/mgmt/finances"
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-4 py-2.5 rounded-lg font-bold text-sm border border-emerald-200 transition-colors shadow-sm flex items-center gap-2"
          >
            💳 {isPurePassiveOwner ? "Financial Statements" : "Finances"}
          </Link>
          <Link
            href="/mgmt/properties/new"
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg font-bold text-sm transition-colors shadow-sm flex items-center gap-2"
          >
            ➕ New Listing
          </Link>
        </div>
      </div>

      {/* Analytics Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
          <span className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-1">
            {isPurePassiveOwner
              ? "Expected Net Payout / Mo"
              : isAgentRole
              ? "Managed Gross Rent"
              : "Potential Revenue"}
          </span>
          <p className="text-3xl font-black text-blue-600">
            Ksh {(isPurePassiveOwner ? netOwnerMonthlyRent : potentialRevenue).toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
          <span className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Total Units
          </span>
          <p className="text-3xl font-black text-slate-800">{totalUnits}</p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-emerald-100 shadow-sm flex flex-col justify-center relative overflow-hidden">
          <div className="absolute right-0 top-0 w-2 h-full bg-emerald-500"></div>
          <span className="text-sm font-semibold text-emerald-600 uppercase tracking-wider mb-1">
            Occupied Units
          </span>
          <p className="text-3xl font-black text-slate-800">{occupiedUnits}</p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-amber-100 shadow-sm flex flex-col justify-center relative overflow-hidden">
          <div className="absolute right-0 top-0 w-2 h-full bg-amber-400"></div>
          <span className="text-sm font-semibold text-amber-600 uppercase tracking-wider mb-1">
            Vacant Units
          </span>
          <p className="text-3xl font-black text-slate-800">{vacantUnits}</p>
        </div>
      </div>

      {/* ================================================================
          SECTION A: PASSIVE OWNER VIEW (VACANCY + FINANCIAL SUMMARY ONLY)
         ================================================================ */}
      {delegatedOwnerProperties.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
          <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                🏢 Agent-Managed Building Occupancy &amp; Payouts
              </h2>
              <p className="text-xs text-slate-500">
                Operations, tours, and tenant maintenance are handled by your appointed managing agent.
              </p>
            </div>
            <Link
              href="/mgmt/finances"
              className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg transition-colors w-fit"
            >
              View Payment Ledger &rarr;
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/60 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                  <th className="px-6 py-3.5">Unit &amp; Location</th>
                  <th className="px-6 py-3.5">Occupancy Status</th>
                  <th className="px-6 py-3.5 text-right">Monthly Rent</th>
                  <th className="px-6 py-3.5 text-right">Agency Fee</th>
                  <th className="px-6 py-3.5 text-right">Net Owner Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {delegatedOwnerProperties.map((p) => {
                  const gross = p.pricePerMonth || 0;
                  const feePercent = p.agencyFeePercent || 0;
                  const feeAmount = Math.round(gross * (feePercent / 100));
                  const netPayout = gross - feeAmount;
                  const isVacant = p.isAvailable;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-slate-800">{p.title}</p>
                        <p className="text-xs text-slate-500">📍 {p.location}</p>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {isVacant ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                            Vacant (Listed)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            Occupied
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap text-sm font-bold text-slate-700">
                        Ksh {gross.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap text-xs font-semibold text-amber-700">
                        -{feePercent}% (Ksh {feeAmount.toLocaleString()})
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap text-base font-black text-emerald-700">
                        {isVacant ? (
                          <span className="text-xs font-semibold text-slate-400">
                            Ksh {netPayout.toLocaleString()} upon occupancy
                          </span>
                        ) : (
                          `Ksh ${netPayout.toLocaleString()}`
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================
          SECTION B: OPERATIONAL VIEW (ONLY FOR AGENT OR SELF-MANAGED UNITS)
         ================================================================ */}
      {hasOperationalUnits && (
        <>
          {/* Active Tenants & Leases */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
            <div className="bg-rose-50 border-b border-rose-100 px-6 py-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-rose-900">
                👥 Active Tenants &amp; Leases ({activeTenants.length})
              </h2>
            </div>

            {activeTenants.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {activeTenants.map((lease) => {
                  const isManagedByMeAsAgent = lease.agentId === dbUser.id;

                  return (
                    <Link
                      key={lease.id}
                      href={`/mgmt/leases/${lease.id}`}
                      className="block p-6 hover:bg-slate-50 transition-colors group"
                    >
                      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex-grow">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-lg font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                              {lease.tenantName || "Unknown Tenant"}
                            </h3>
                            {isManagedByMeAsAgent && (
                              <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                                Client Unit ({lease.agencyFeePercent}% Fee)
                              </span>
                            )}
                            <span className="text-xs font-bold bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                              Manage Lease &rarr;
                            </span>
                          </div>
                          <p className="text-sm text-slate-500 mt-1">
                            🏠 {lease.propertyTitle}
                          </p>
                          <p className="text-sm font-medium text-slate-600 mt-1">
                            Rent: Ksh {lease.rentAmount.toLocaleString()} / mo
                          </p>
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto">
                          {lease.status === "active" && (
                            <span className="px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-bold uppercase tracking-wide">
                              Active
                            </span>
                          )}
                          {lease.status === "move_out_pending" && (
                            <span className="px-3 py-1.5 bg-amber-100 text-amber-800 rounded-lg text-xs font-bold uppercase tracking-wide">
                              Requested Move-Out
                            </span>
                          )}
                          {lease.status === "eviction_notice" && (
                            <span className="px-3 py-1.5 bg-rose-100 text-rose-800 rounded-lg text-xs font-bold uppercase tracking-wide">
                              Notice Issued
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-10 px-4">
                <p className="text-slate-500 font-medium">
                  You currently have no active tenants linked yet.
                </p>
              </div>
            )}
          </div>

          {/* Directly Managed Properties List */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Manage Properties</h2>
              {assignableUnits.length > 0 && (
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                  {assignableUnits.length} {assignableUnits.length === 1 ? "unit" : "units"} ready for tenant assignment
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {directlyManagedProperties.map((p) => {
                const isManagedByMeAsAgent = p.agentId === dbUser.id;
                const hasActiveLease = leasedPropertyIds.has(p.id);

                return (
                  <div
                    key={p.id}
                    className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex-grow flex items-center gap-4">
                      {p.imageUrl && (
                        <img
                          src={p.imageUrl}
                          alt={p.title}
                          className="w-16 h-16 rounded-lg object-cover border border-slate-200 hidden sm:block"
                        />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5 mb-1">
                          <h3 className="text-lg font-bold text-slate-800 line-clamp-1">
                            {p.title}
                          </h3>
                          <StatusDropdown
                            propertyId={p.id}
                            isAvailable={p.isAvailable}
                          />
                          {!hasActiveLease && !p.isAvailable && (
                            <span className="text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
                              Needs Tenant Link
                            </span>
                          )}
                          {isManagedByMeAsAgent && (
                            <span className="text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                              Owner: {p.ownerName || "Client"} ({p.agencyFeePercent}% fee)
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-500">📍 {p.location}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 md:gap-6 w-full md:w-auto justify-between md:justify-end">
                      <div className="text-left sm:text-right">
                        <span className="block text-lg font-black text-slate-800">
                          Ksh {p.pricePerMonth.toLocaleString()}
                        </span>
                        <span className="block text-xs text-slate-500 font-medium">
                          per month
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {!hasActiveLease && (
                          <AssignTenantModal
                            preselectedUnit={{
                              id: p.id,
                              title: p.title,
                              location: p.location,
                              pricePerMonth: p.pricePerMonth,
                              isAvailable: p.isAvailable,
                            }}
                            variant="row"
                          />
                        )}
                        <PropertyActions propertyId={p.id} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Empty State when user has zero units */}
      {myProperties.length === 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 text-center py-16 px-4">
          <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">🏠</span>
          </div>
          <h3 className="text-lg font-medium text-slate-900 mb-1">
            No properties listed yet
          </h3>
          <p className="text-slate-500 mb-6 max-w-sm mx-auto">
            Start earning by listing your first unit or bulk-adding an apartment building.
          </p>
          <Link
            href="/mgmt/properties/new"
            className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-lg font-semibold transition-colors"
          >
            List a Property
          </Link>
        </div>
      )}
    </div>
  );
}