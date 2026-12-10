"use client";

import React, { useState } from "react";
import Link from "next/link";
import TicketStatusDropdown from "@/components/TicketStatusDropdown";

export interface MaintenanceTicketItem {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  createdAt: Date;
  propertyTitle: string;
  tenantName: string | null;
  leaseId: string;
}

type TicketFilter = "actionable" | "open" | "in_progress" | "resolved" | "all";

export default function MgmtMaintenanceWorkspace({
  tickets,
}: {
  tickets: MaintenanceTicketItem[];
}) {
  const openCount = tickets.filter((t) => t.status === "open").length;
  const inProgressCount = tickets.filter(
    (t) => t.status === "in_progress"
  ).length;
  const resolvedCount = tickets.filter((t) => t.status === "resolved").length;
  const actionableCount = openCount + inProgressCount;

  const [filter, setFilter] = useState<TicketFilter>(
    actionableCount > 0 ? "actionable" : "all"
  );

  const filteredTickets = tickets.filter((t) => {
    if (filter === "actionable")
      return t.status === "open" || t.status === "in_progress";
    if (filter === "open") return t.status === "open";
    if (filter === "in_progress") return t.status === "in_progress";
    if (filter === "resolved") return t.status === "resolved";
    return true;
  });

  const tabs: { id: TicketFilter; label: string; count: number }[] = [
    { id: "actionable", label: "Active", count: actionableCount },
    { id: "open", label: "Open", count: openCount },
    { id: "in_progress", label: "In Progress", count: inProgressCount },
    { id: "resolved", label: "Resolved", count: resolvedCount },
    { id: "all", label: "All", count: tickets.length },
  ];

  return (
    <div>
      {/* Segmented Status Tabs */}
      <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs mb-5 flex overflow-x-auto gap-1.5 no-scrollbar">
        {tabs.map((tab) => {
          const isActive = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all inline-flex items-center gap-1.5 ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Ticket List */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        {filteredTickets.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {filteredTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="p-4 sm:px-6 sm:py-4 hover:bg-slate-50 transition-colors"
              >
                <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-3">
                  <div className="min-w-0 flex-grow">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                        {ticket.title}
                      </h3>
                      {ticket.priority === "emergency" && (
                        <span className="text-[10px] font-bold text-rose-600 uppercase bg-rose-100 px-2 py-0.5 rounded-full">
                          Emergency
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 mt-0.5">
                      🏠 {ticket.propertyTitle} • 👤{" "}
                      {ticket.tenantName || "Resident"} • 📅{" "}
                      {new Date(ticket.createdAt).toLocaleDateString("en-GB")}
                    </p>

                    <p className="text-xs sm:text-sm text-slate-600 mt-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      {ticket.description}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                    <TicketStatusDropdown
                      ticketId={ticket.id}
                      currentStatus={ticket.status}
                    />
                    <Link
                      href={`/mgmt/leases/${ticket.leaseId}`}
                      className="text-xs font-bold text-blue-600 hover:text-blue-800"
                    >
                      View Lease &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-10 text-center text-slate-500">
            <p className="text-sm font-medium">
              No maintenance tickets in this view.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}