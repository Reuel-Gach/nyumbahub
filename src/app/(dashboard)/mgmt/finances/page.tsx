import React from "react";
import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { eq } from "drizzle-orm";
import { getLandlordLedger } from "@/lib/actions/payments";
import { getActiveLeases } from "@/lib/actions/leases";
import LogPaymentForm from "@/components/LogPaymentForm";
import PaymentActions from "@/components/PaymentActions";

export const dynamic = 'force-dynamic';

export default async function FinancesPage() {
  const clerkUser = await currentUser();
  let currentUserId = "";
  if (clerkUser) {
    const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUser.id));
    if (dbUser) currentUserId = dbUser.id;
  }

  const ledgerData = await getLandlordLedger();
  const activeLeases = await getActiveLeases();

  // Only allow logging payments on leases where this user is the active manager (Agent or direct Owner)
  const managedLeases = activeLeases.filter(
    (lease) => lease.agentId === currentUserId || (!lease.agentId && lease.landlordId === currentUserId)
  );

  // Separate Verified (completed) vs Pending Receipts
  const verifiedPayments = ledgerData.filter((p) => p.status === "completed");
  const pendingPayments = ledgerData.filter((p) => p.status === "pending");

  const verifiedGross = verifiedPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalAgencyCommission = verifiedPayments.reduce((sum, p) => {
    const feePercent = p.agentId ? p.agencyFeePercent : 0;
    return sum + Math.round(p.amount * (feePercent / 100));
  }, 0);
  const netOwnerRemittance = verifiedGross - totalAgencyCommission;
  const pendingAmount = pendingPayments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 mt-4">
      
      {/* Back to Dashboard Navigation */}
      <div className="mb-4">
        <Link 
          href="/mgmt/dashboard" 
          className="text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors flex items-center gap-1 w-fit"
        >
          &larr; Back to Dashboard
        </Link>
      </div>

      {/* Header Area */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-800">Financial Ledger &amp; Payouts</h1>
          <p className="text-slate-500 mt-1">Verify M-Pesa receipts, track agency commissions, and calculate owner remittances.</p>
        </div>
        
        {managedLeases.length > 0 && <LogPaymentForm activeLeases={managedLeases} />}
      </div>

      {/* Analytics KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl">
          <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider block mb-1">
            Verified Gross Rent
          </span>
          <span className="text-2xl font-black text-emerald-700">
            Ksh {verifiedGross.toLocaleString()}
          </span>
        </div>

        <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl">
          <span className="text-xs font-bold text-amber-800 uppercase tracking-wider block mb-1">
            Agency Commission
          </span>
          <span className="text-2xl font-black text-amber-700">
            Ksh {totalAgencyCommission.toLocaleString()}
          </span>
        </div>

        <div className="bg-blue-50 border border-blue-200 p-5 rounded-2xl">
          <span className="text-xs font-bold text-blue-800 uppercase tracking-wider block mb-1">
            Net Owner Remittance
          </span>
          <span className="text-2xl font-black text-blue-700">
            Ksh {netOwnerRemittance.toLocaleString()}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-5 rounded-2xl">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Pending Verification ({pendingPayments.length})
          </span>
          <span className="text-2xl font-black text-slate-800">
            Ksh {pendingAmount.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex justify-between items-center">
          <h2 className="text-lg font-bold text-slate-800">Transaction History</h2>
          {pendingPayments.length > 0 && (
            <span className="text-xs font-bold bg-amber-100 text-amber-800 px-3 py-1 rounded-full">
              {pendingPayments.length} awaiting confirmation
            </span>
          )}
        </div>

        {ledgerData.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Tenant &amp; Property</th>
                  <th className="px-6 py-4">Method &amp; Ref</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Amount &amp; Split (Ksh)</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerData.map((payment) => {
                  const feeRate = payment.agentId ? payment.agencyFeePercent : 0;
                  const rowFee = Math.round(payment.amount * (feeRate / 100));
                  const rowNetOwner = payment.amount - rowFee;

                  return (
                    <tr
                      key={payment.paymentId}
                      className={`transition-colors ${
                        payment.status === "pending" ? "bg-amber-50/40 hover:bg-amber-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 font-medium">
                        {new Date(payment.date).toLocaleDateString('en-GB')}
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-bold text-slate-800">{payment.tenantName}</p>
                        <p className="text-xs text-slate-500">{payment.propertyTitle}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold uppercase
                          ${payment.method === 'm-pesa' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}
                        `}>
                          {payment.method === 'm-pesa' ? '🟢 M-PESA' : payment.method === 'cash' ? '💵 CASH' : '🏦 BANK'}
                        </span>
                        {payment.reference && (
                          <p className="text-xs text-slate-600 mt-1 font-mono font-semibold">{payment.reference}</p>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {payment.status === "completed" && (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                            Verified
                          </span>
                        )}
                        {payment.status === "pending" && (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                            Pending Review
                          </span>
                        )}
                        {payment.status === "failed" && (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                            Rejected
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <span className="block text-base font-black text-slate-800">
                          {payment.amount.toLocaleString()}
                        </span>
                        {feeRate > 0 && (
                          <span className="block text-[11px] text-slate-500">
                            Fee: -{rowFee.toLocaleString()} | Owner: {rowNetOwner.toLocaleString()}
                          </span>
                        )}
                      </td>
                      
                      <td className="px-6 py-4 whitespace-nowrap">
                        <PaymentActions
                          payment={{
                            id: payment.paymentId,
                            amount: payment.amount,
                            method: payment.method || "m-pesa",
                            reference: payment.reference,
                            status: payment.status,
                          }}
                          readOnly={payment.isDelegatedToAgent}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-16 px-4">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            </div>
            <h3 className="text-lg font-medium text-slate-900 mb-1">No payments recorded yet</h3>
            <p className="text-slate-500 mb-6">When tenants submit M-Pesa receipts or you log payments, they appear here.</p>
          </div>
        )}
      </div>
    </div>
  );
}