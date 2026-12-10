import React from "react";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { eq } from "drizzle-orm";
import { getLandlordLedger } from "@/lib/actions/payments";
import { getPortfolioExpenses } from "@/lib/actions/expenses";
import {
  getPortfolioRemittances,
  getManagedOwnersList,
} from "@/lib/actions/remittances";
import StatementWorkspace, {
  StatementOwnerOption,
} from "@/components/StatementWorkspace";

export const dynamic = "force-dynamic";

export default async function MonthlyStatementPage() {
  const clerkUser = await currentUser();
  let issuerName = "NyumbaHub Management";
  let issuerEmail = "";

  if (clerkUser) {
    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));
    if (dbUser) {
      issuerName = dbUser.agencyName || dbUser.fullName || issuerName;
      issuerEmail = dbUser.email || "";
    }
  }

  const [ledgerData, expensesData, remittancesData, managedOwnersRows] =
    await Promise.all([
      getLandlordLedger(),
      getPortfolioExpenses(),
      getPortfolioRemittances(),
      getManagedOwnersList(),
    ]);

  const verifiedPayments = ledgerData
    .filter((p) => p.status === "completed")
    .map((p) => ({
      id: p.paymentId,
      date: new Date(p.date).toISOString(),
      propertyTitle: p.propertyTitle,
      tenantName: p.tenantName,
      isDelegatedToAgent: p.isDelegatedToAgent,
      method: p.method || "m-pesa",
      reference: p.reference,
      amount: p.amount,
      agentId: p.agentId,
      agencyFeePercent: p.agencyFeePercent,
      landlordId: p.landlordId,
    }));

  const serializedExpenses = expensesData.map((e) => ({
    id: e.id,
    date: new Date(e.expenseDate).toISOString(),
    title: e.title,
    propertyTitle: e.propertyTitle,
    category: e.category,
    receiptReference: e.receiptReference,
    deductFromOwner: e.deductFromOwner,
    amount: e.amount,
    landlordId: e.landlordId,
  }));

  const serializedRemittances = remittancesData.map((r) => ({
    id: r.id,
    date: new Date(r.remittanceDate).toISOString(),
    ownerName: r.ownerName || r.ownerEmail,
    propertyTitle: r.propertyTitle || "All Managed Units",
    periodLabel: r.periodLabel,
    paymentMethod: r.paymentMethod,
    referenceNumber: r.referenceNumber,
    amount: r.amount,
    landlordId: r.landlordId,
  }));

  const ownerMap = new Map<string, StatementOwnerOption>();
  for (const row of managedOwnersRows) {
    if (!ownerMap.has(row.landlordId)) {
      ownerMap.set(row.landlordId, {
        landlordId: row.landlordId,
        ownerName: row.ownerName || row.ownerEmail,
        ownerEmail: row.ownerEmail,
      });
    }
  }

  return (
    <StatementWorkspace
      issuerName={issuerName}
      issuerEmail={issuerEmail}
      payments={verifiedPayments}
      expenses={serializedExpenses}
      remittances={serializedRemittances}
      owners={Array.from(ownerMap.values())}
    />
  );
}