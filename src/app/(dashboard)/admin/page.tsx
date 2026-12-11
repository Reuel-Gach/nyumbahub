import React from "react";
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
      <div className="mb-5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Platform Control Center</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          NyumbaHub Admin
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Platform analytics, market benchmarks, user governance &amp; push
          broadcasts
        </p>
      </div>

      <AdminDashboardWorkspace data={data} />
    </div>
  );
}