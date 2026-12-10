import React from "react";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { properties } from "@/db/schema/properties";
import { leases } from "@/db/schema/leases";
import { maintenanceTickets } from "@/db/schema/maintenance_tickets";
import { eq, desc, or, and, isNull } from "drizzle-orm";
import Link from "next/link";
import MgmtMaintenanceWorkspace from "@/components/MgmtMaintenanceWorkspace";

export const dynamic = "force-dynamic";

export default async function LandlordMaintenanceHub() {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id));
  if (!dbUser) return null;

  const allTickets = await db
    .select({
      id: maintenanceTickets.id,
      title: maintenanceTickets.title,
      description: maintenanceTickets.description,
      status: maintenanceTickets.status,
      priority: maintenanceTickets.priority,
      createdAt: maintenanceTickets.createdAt,
      propertyTitle: properties.title,
      tenantName: users.fullName,
      leaseId: leases.id,
    })
    .from(maintenanceTickets)
    .innerJoin(properties, eq(maintenanceTickets.propertyId, properties.id))
    .innerJoin(users, eq(maintenanceTickets.tenantId, users.id))
    .innerJoin(leases, eq(properties.id, leases.propertyId))
    .where(
      or(
        eq(properties.agentId, dbUser.id),
        and(eq(properties.landlordId, dbUser.id), isNull(properties.agentId))
      )
    )
    .orderBy(desc(maintenanceTickets.createdAt));

  const seenIds = new Set<string>();
  const uniqueTickets = allTickets.filter((ticket) => {
    if (seenIds.has(ticket.id)) return false;
    seenIds.add(ticket.id);
    return true;
  });

  const openCount = uniqueTickets.filter((t) => t.status === "open").length;
  const inProgressCount = uniqueTickets.filter(
    (t) => t.status === "in_progress"
  ).length;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      {/* Compact Header */}
      <div className="mb-5">
        <Link
          href="/mgmt/dashboard"
          className="text-xs sm:text-sm font-medium text-slate-500 hover:text-blue-600 transition-colors inline-flex items-center gap-1 mb-2"
        >
          &larr; Dashboard
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
          Maintenance Hub
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Repair requests across actively managed units
        </p>
      </div>

      {/* Single-Row Compact 3-Column Metrics */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mb-5">
        <div className="bg-amber-50 border border-amber-200 p-3 sm:p-5 rounded-xl">
          <p className="text-[10px] sm:text-xs font-bold text-amber-700 uppercase tracking-wider">
            Open
          </p>
          <p className="text-xl sm:text-3xl font-black text-amber-900 mt-0.5">
            {openCount}
          </p>
        </div>
        <div className="bg-blue-50 border border-blue-200 p-3 sm:p-5 rounded-xl">
          <p className="text-[10px] sm:text-xs font-bold text-blue-700 uppercase tracking-wider">
            In Progress
          </p>
          <p className="text-xl sm:text-3xl font-black text-blue-900 mt-0.5">
            {inProgressCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 p-3 sm:p-5 rounded-xl">
          <p className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
            Total
          </p>
          <p className="text-xl sm:text-3xl font-black text-slate-800 mt-0.5">
            {uniqueTickets.length}
          </p>
        </div>
      </div>

      <MgmtMaintenanceWorkspace tickets={uniqueTickets} />
    </div>
  );
}