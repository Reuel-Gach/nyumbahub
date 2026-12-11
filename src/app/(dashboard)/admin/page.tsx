import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getAdminDashboardData } from "@/lib/actions/admin";
import AdminDashboardWorkspace from "@/components/AdminDashboardWorkspace";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  let data;
  try {
    data = await getAdminDashboardData();
  } catch {
    redirect("/dashboard");
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      {/* Header + Cross-Console Switchers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Platform Control Center</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            NyumbaHub Admin
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            User governance, listing verification, ledger audit &amp; push
            broadcasts
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <Link
            href="/mgmt/dashboard"
            className="px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold bg-slate-900 hover:bg-slate-800 text-white text-center transition-colors shadow-2xs"
          >
            🏢 Landlord View
          </Link>
          <Link
            href="/tenant/dashboard"
            className="px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-center transition-colors shadow-2xs"
          >
            🏡 Tenant View
          </Link>
        </div>
      </div>

      <AdminDashboardWorkspace data={data} />
    </div>
  );
}