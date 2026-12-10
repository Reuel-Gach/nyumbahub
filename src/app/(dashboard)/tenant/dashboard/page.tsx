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
import ActionMenu from "../../../../components/ActionMenu";
import MgmtDashboardWorkspace from "../../../../components/MgmtDashboardWorkspace";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const dbUser = await syncAndClaimClerkUser(clerkUser);
  const myProperties = await getLandlordProperties();

  if (myProperties.length > 0 && dbUser.role === "tenant") {
    const hasAgentManagedUnits = myProperties.some(
      (p) => p.agentId === dbUser.id
    );
    const upgradedRole = hasAgentManagedUnits ? "agent" : "landlord";
    await db
      .update(users)
      .set({ role: upgradedRole })
      .where(eq(users.id, dbUser.id));
    dbUser.role = upgradedRole;
  }

  if (dbUser.role !== "landlord" && dbUser.role !== "agent") {
    const tenantData = await getTenantDashboardData();
    return <TenantDashboardView tenantData={tenantData} />;
  }

  const isAgentRole = dbUser.role === "agent";

  const directlyManagedProperties = myProperties.filter(
    (p) => p.agentId === dbUser.id || !p.agentId
  );

  const delegatedOwnerProperties = myProperties.filter(
    (p) => Boolean(p.agentId && p.agentId !== dbUser.id)
  );

  const hasOperationalUnits = directlyManagedProperties.length > 0;
  const isPurePassiveOwner =
    !isAgentRole && !hasOperationalUnits && delegatedOwnerProperties.length > 0;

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
            inArray(leases.status, [
              "active",
              "move_out_pending",
              "eviction_notice",
            ])
          )
        )
    : [];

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
    <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      {/* Compact Header with Single-Row Mobile Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-5 gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
              {isAgentRole
                ? "Agent Console"
                : isPurePassiveOwner
                ? "Owner Portfolio"
                : "Landlord Console"}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                isAgentRole
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-blue-50 text-blue-700 border-blue-200"
              }`}
            >
              {isAgentRole ? "Managing Agent" : "Property Owner"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isAgentRole
              ? "Client properties, leases, repairs & commissions"
              : isPurePassiveOwner
              ? "Occupancy status, gross rent & net agency payouts"
              : "Portfolio performance, tenants & unit occupancy"}
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Link
            href="/mgmt/properties/new"
            className="flex-1 sm:flex-initial justify-center bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2.5 rounded-lg font-bold text-xs sm:text-sm transition-colors shadow-xs inline-flex items-center gap-1.5"
          >
            <span>+ New Listing</span>
          </Link>

          <ActionMenu
            label="Manage"
            variant="secondary"
            align="auto"
            items={[
              {
                label: isPurePassiveOwner
                  ? "Financial Statements"
                  : "Finances & Ledger",
                href: "/mgmt/finances",
                icon: "💳",
                description: "Rent collections, bills & payouts",
              },
              ...(hasOperationalUnits
                ? [
                    {
                      label: "Maintenance Hub",
                      href: "/mgmt/maintenance",
                      icon: "🛠️",
                      description: "Track & update tenant repair tickets",
                    },
                    {
                      label: "Tour Requests",
                      href: "/mgmt/tours",
                      icon: "📅",
                      description: "Approve viewings & chat with prospects",
                    },
                  ]
                : []),
            ]}
          >
            {assignableUnits.length > 0 && (
              <AssignTenantModal
                assignableUnits={assignableUnits}
                variant="header"
              />
            )}
          </ActionMenu>
        </div>
      </div>

      {/* Compact 2x2 KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-5">
        <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider block">
            {isPurePassiveOwner
              ? "Est. Net / Mo"
              : isAgentRole
              ? "Managed Rent"
              : "Potential Rent"}
          </span>
          <p className="text-lg sm:text-2xl font-black text-blue-600 mt-0.5">
            Ksh{" "}
            {(isPurePassiveOwner
              ? netOwnerMonthlyRent
              : potentialRevenue
            ).toLocaleString()}
          </p>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider block">
            Total Units
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-800 mt-0.5">
            {totalUnits}
          </p>
        </div>

        <div className="bg-emerald-50/60 p-3.5 sm:p-5 rounded-xl border border-emerald-200 shadow-xs">
          <span className="text-[10px] sm:text-xs font-bold text-emerald-700 uppercase tracking-wider block">
            Occupied
          </span>
          <p className="text-lg sm:text-2xl font-black text-emerald-900 mt-0.5">
            {occupiedUnits}
          </p>
        </div>

        <div className="bg-amber-50/60 p-3.5 sm:p-5 rounded-xl border border-amber-200 shadow-xs">
          <span className="text-[10px] sm:text-xs font-bold text-amber-700 uppercase tracking-wider block">
            Vacant
          </span>
          <p className="text-lg sm:text-2xl font-black text-amber-900 mt-0.5">
            {vacantUnits}
          </p>
        </div>
      </div>

      {/* Zero-Scroll Tabbed Workspace */}
      {myProperties.length > 0 ? (
        <MgmtDashboardWorkspace
          hasOperationalUnits={hasOperationalUnits}
          hasDelegatedUnits={delegatedOwnerProperties.length > 0}
          isPurePassiveOwner={isPurePassiveOwner}
          activeTenantsCount={activeTenants.length}
          managedPropertiesCount={directlyManagedProperties.length}
          delegatedPropertiesCount={delegatedOwnerProperties.length}
          assignableCount={assignableUnits.length}
          tenantsSection={
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-bold text-slate-800">
                  Active Tenants &amp; Leases ({activeTenants.length})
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
                        className="block p-4 sm:px-6 sm:py-4 hover:bg-slate-50 transition-colors group"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-slate-800 group-hover:text-blue-600 transition-colors truncate">
                                {lease.tenantName || "Unknown Tenant"}
                              </h3>
                              {isManagedByMeAsAgent && (
                                <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                                  Client ({lease.agencyFeePercent}%)
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              🏠 {lease.propertyTitle} •{" "}
                              <span className="font-semibold text-slate-700">
                                Ksh {lease.rentAmount.toLocaleString()}/mo
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {lease.status === "active" && (
                              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold uppercase tracking-wide">
                                Active
                              </span>
                            )}
                            {lease.status === "move_out_pending" && (
                              <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded-full text-[10px] font-bold uppercase tracking-wide">
                                Move-Out
                              </span>
                            )}
                            {lease.status === "eviction_notice" && (
                              <span className="px-2.5 py-1 bg-rose-100 text-rose-800 rounded-full text-[10px] font-bold uppercase tracking-wide">
                                Notice
                              </span>
                            )}
                            <span className="text-slate-400 group-hover:text-blue-600 text-sm font-bold">
                              &rarr;
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-10 px-4">
                  <p className="text-slate-500 text-sm font-medium">
                    No active tenants linked yet.
                  </p>
                </div>
              )}
            </div>
          }
          propertiesSection={
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-800">
                  Managed Units ({directlyManagedProperties.length})
                </h2>
                {assignableUnits.length > 0 && (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    {assignableUnits.length} unassigned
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
                      className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {p.imageUrl && (
                          <img
                            src={p.imageUrl}
                            alt={p.title}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 hidden sm:block"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-bold text-slate-800 truncate">
                              {p.title}
                            </h3>
                            <StatusDropdown
                              propertyId={p.id}
                              isAvailable={p.isAvailable}
                            />
                            {!hasActiveLease && !p.isAvailable && (
                              <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded">
                                Needs Tenant
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            📍 {p.location} •{" "}
                            <span className="font-bold text-slate-700">
                              Ksh {p.pricePerMonth.toLocaleString()}/mo
                            </span>
                            {isManagedByMeAsAgent
                              ? ` • Owner: ${p.ownerName || "Client"} (${p.agencyFeePercent}%)`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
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
                  );
                })}
              </div>
            </div>
          }
          delegatedSection={
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-800">
                  Agent-Managed Units ({delegatedOwnerProperties.length})
                </h2>
                <Link
                  href="/mgmt/finances"
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800"
                >
                  View Ledger &rarr;
                </Link>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {delegatedOwnerProperties.map((p) => {
                  const gross = p.pricePerMonth || 0;
                  const feePercent = p.agencyFeePercent || 0;
                  const netPayout =
                    gross - Math.round(gross * (feePercent / 100));
                  const isVacant = p.isAvailable;

                  return (
                    <div key={p.id} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-800">
                            {p.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            📍 {p.location}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            isVacant
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {isVacant ? "Vacant" : "Occupied"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-slate-500">
                          Gross Ksh {gross.toLocaleString()} (-{feePercent}%)
                        </span>
                        <span className="font-black text-emerald-700">
                          Net Ksh {netPayout.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                      <th className="px-6 py-3.5">Unit &amp; Location</th>
                      <th className="px-6 py-3.5">Occupancy</th>
                      <th className="px-6 py-3.5 text-right">Monthly Rent</th>
                      <th className="px-6 py-3.5 text-right">Agency Fee</th>
                      <th className="px-6 py-3.5 text-right">Net Payout</th>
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
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-6 py-3.5">
                            <p className="font-bold text-sm text-slate-800">
                              {p.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              📍 {p.location}
                            </p>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                isVacant
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {isVacant ? "Vacant" : "Occupied"}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 text-right text-sm font-bold text-slate-700">
                            Ksh {gross.toLocaleString()}
                          </td>
                          <td className="px-6 py-3.5 text-right text-xs font-semibold text-amber-700">
                            -{feePercent}% (Ksh {feeAmount.toLocaleString()})
                          </td>
                          <td className="px-6 py-3.5 text-right text-sm font-black text-emerald-700">
                            {isVacant
                              ? `Ksh ${netPayout.toLocaleString()} upon occupancy`
                              : `Ksh ${netPayout.toLocaleString()}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          }
        />
      ) : (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 text-center py-12 px-4">
          <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mx-auto mb-3 text-xl">
            🏠
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">
            No properties listed yet
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mb-5 max-w-sm mx-auto">
            Add your first unit or bulk-onboard an apartment building.
          </p>
          <Link
            href="/mgmt/properties/new"
            className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-xs sm:text-sm font-bold"
          >
            List a Property
          </Link>
        </div>
      )}
    </div>
  );
}