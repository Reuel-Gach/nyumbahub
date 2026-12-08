"use server";

import { db } from "@/db";
import { maintenanceTickets } from "@/db/schema/maintenance_tickets";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { eq, desc } from "drizzle-orm";
import { currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

// 1. Tenant Action: Submit a new maintenance ticket
export async function createMaintenanceTicket(data: {
  propertyId: string;
  title: string;
  description: string;
  priority: string;
}) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUser.id));
  if (!dbUser) throw new Error("User not found");

  await db.insert(maintenanceTickets).values({
    propertyId: data.propertyId,
    tenantId: dbUser.id,
    title: data.title,
    description: data.description,
    priority: data.priority,
    status: "open",
  });

  revalidatePath("/tenant/leases/[id]", "page");
  revalidatePath("/mgmt/maintenance");
  return { success: true };
}

// 2. Tenant Action: Get their own tickets
export async function getTenantTickets() {
  const clerkUser = await currentUser();
  if (!clerkUser) return [];

  const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUser.id));
  if (!dbUser) return [];

  return await db
    .select({
      id: maintenanceTickets.id,
      title: maintenanceTickets.title,
      description: maintenanceTickets.description,
      status: maintenanceTickets.status,
      priority: maintenanceTickets.priority,
      createdAt: maintenanceTickets.createdAt,
      propertyTitle: properties.title,
    })
    .from(maintenanceTickets)
    .innerJoin(properties, eq(maintenanceTickets.propertyId, properties.id))
    .where(eq(maintenanceTickets.tenantId, dbUser.id))
    .orderBy(desc(maintenanceTickets.createdAt));
}

// 3. Manager Action: Update Ticket Status (Managing Agent or Direct Landlord)
export async function updateTicketStatus(ticketId: string, newStatus: string) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkUser.id));
  if (!dbUser) throw new Error("User not found");

  const [ticketRecord] = await db
    .select({
      id: maintenanceTickets.id,
      landlordId: properties.landlordId,
      agentId: properties.agentId,
    })
    .from(maintenanceTickets)
    .innerJoin(properties, eq(maintenanceTickets.propertyId, properties.id))
    .where(eq(maintenanceTickets.id, ticketId));

  if (!ticketRecord) throw new Error("Ticket not found");

  const isAuthorizedManager =
    ticketRecord.agentId === dbUser.id ||
    (!ticketRecord.agentId && ticketRecord.landlordId === dbUser.id);

  if (!isAuthorizedManager) {
    throw new Error("Unauthorized: Only the active property manager can update ticket status.");
  }

  await db
    .update(maintenanceTickets)
    .set({ status: newStatus, updatedAt: new Date() })
    .where(eq(maintenanceTickets.id, ticketId));

  revalidatePath("/mgmt/maintenance");
  revalidatePath("/mgmt/leases/[id]", "page");
  revalidatePath("/mgmt/dashboard");
  revalidatePath("/dashboard");
  return { success: true };
}