"use server";

import { db } from "@/db";
import { propertyExpenses } from "@/db/schema/expenses";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { eq, desc, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";

type ExpenseCategory =
  | "plumbing"
  | "electrical"
  | "painting"
  | "carpentry"
  | "security"
  | "cleaning"
  | "utilities"
  | "other";

// Helper: Verify logged-in user is the active manager (Agent or direct Owner) for a property
async function assertCanManageProperty(propertyId: string, clerkUserId: string) {
  const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUserId));
  if (!dbUser) throw new Error("User profile not found.");

  const [property] = await db
    .select({
      id: properties.id,
      landlordId: properties.landlordId,
      agentId: properties.agentId,
    })
    .from(properties)
    .where(eq(properties.id, propertyId));

  if (!property) throw new Error("Property not found.");

  const isAuthorized =
    property.agentId === dbUser.id ||
    (!property.agentId && property.landlordId === dbUser.id);

  if (!isAuthorized) {
    throw new Error("Unauthorized: Only the active property manager can log expenses for this unit.");
  }

  return dbUser;
}

// --- 1. WRITE ACTION: Log a Repair or Property Expense ---
export async function logPropertyExpense(formData: FormData) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const propertyId = formData.get("propertyId") as string;
    const title = (formData.get("title") as string || "").trim();
    const category = (formData.get("category") as ExpenseCategory) || "other";
    const amountStr = formData.get("amount") as string;
    const expenseDateStr = formData.get("expenseDate") as string;
    const receiptReference = (formData.get("receiptReference") as string || "").trim().toUpperCase();
    const notes = (formData.get("notes") as string || "").trim();
    const deductFromOwner = formData.get("deductFromOwner") === "on";

    if (!propertyId) throw new Error("Please select a property.");
    if (!title) throw new Error("Please enter a repair or expense description.");

    const dbUser = await assertCanManageProperty(propertyId, clerkUser.id);

    const amount = parseInt(amountStr, 10);
    if (isNaN(amount) || amount <= 0) {
      throw new Error("Please enter a valid expense amount greater than 0.");
    }

    const expenseDate = expenseDateStr ? new Date(expenseDateStr) : new Date();

    await db.insert(propertyExpenses).values({
      propertyId,
      loggedById: dbUser.id,
      category,
      title,
      amount,
      expenseDate,
      receiptReference: receiptReference || null,
      notes: notes || null,
      deductFromOwner,
    });

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to log property expense:", error);
    throw new Error(error.message || "Failed to save expense record.");
  }
}

// --- 2. READ ACTION: Get Portfolio Expenses (for Managing Agents & Owners) ---
export async function getPortfolioExpenses() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUser.id));
    if (!dbUser) return [];

    const rows = await db
      .select({
        id: propertyExpenses.id,
        propertyId: propertyExpenses.propertyId,
        title: propertyExpenses.title,
        category: propertyExpenses.category,
        amount: propertyExpenses.amount,
        expenseDate: propertyExpenses.expenseDate,
        receiptReference: propertyExpenses.receiptReference,
        notes: propertyExpenses.notes,
        deductFromOwner: propertyExpenses.deductFromOwner,
        propertyTitle: properties.title,
        landlordId: properties.landlordId,
        agentId: properties.agentId,
      })
      .from(propertyExpenses)
      .innerJoin(properties, eq(propertyExpenses.propertyId, properties.id))
      .where(
        or(
          eq(properties.landlordId, dbUser.id),
          eq(properties.agentId, dbUser.id)
        )
      )
      .orderBy(desc(propertyExpenses.expenseDate));

    return rows.map((row) => ({
      ...row,
      isDelegatedToAgent: Boolean(row.agentId && row.agentId !== dbUser.id),
    }));
  } catch (error) {
    console.error("Failed to fetch portfolio expenses:", error);
    return [];
  }
}

// --- 3. DELETE ACTION: Remove an Expense Record ---
export async function deletePropertyExpense(expenseId: string) {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) throw new Error("Unauthorized");

    const [existing] = await db
      .select({ propertyId: propertyExpenses.propertyId })
      .from(propertyExpenses)
      .where(eq(propertyExpenses.id, expenseId));

    if (!existing) throw new Error("Expense record not found.");

    await assertCanManageProperty(existing.propertyId, clerkUser.id);

    await db.delete(propertyExpenses).where(eq(propertyExpenses.id, expenseId));

    revalidatePath("/mgmt/finances");
    revalidatePath("/mgmt/dashboard");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to delete expense:", error);
    throw new Error(error.message || "Failed to delete expense record.");
  }
}