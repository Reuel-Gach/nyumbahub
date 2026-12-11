"use server";

import { db } from "@/db";
import { users } from "@/db/schema/users";
import { properties } from "@/db/schema/properties";
import { leases } from "@/db/schema/leases";
import { payments } from "@/db/schema/payments";
import { maintenanceTickets } from "@/db/schema/maintenance_tickets";
import { tourRequests } from "@/db/schema/tours";
import { currentUser } from "@clerk/nextjs/server";
import { desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  createNotificationsBatch,
  CreateNotificationInput,
} from "../notifications-server";

export type PlatformRole = "tenant" | "landlord" | "agent" | "admin";

function getAllowlistedAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function isEmailAllowlistedAdmin(email?: string | null) {
  if (!email) return false;
  return getAllowlistedAdminEmails().includes(email.trim().toLowerCase());
}

export async function checkIsPlatformAdmin(): Promise<boolean> {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return false;

    const primaryEmail =
      clerkUser.emailAddresses[0]?.emailAddress?.trim().toLowerCase() || "";

    if (primaryEmail && getAllowlistedAdminEmails().includes(primaryEmail)) {
      return true;
    }

    const conditions = [eq(users.clerkId, clerkUser.id)];
    if (primaryEmail) {
      conditions.push(ilike(users.email, primaryEmail));
    }

    const matched = await db
      .select({ role: users.role })
      .from(users)
      .where(or(...conditions));

    return matched.some((u) => u.role === "admin");
  } catch {
    return false;
  }
}

async function requireAdmin() {
  const clerkUser = await currentUser();
  if (!clerkUser) {
    throw new Error("Unauthorized: Please sign in.");
  }

  const primaryEmail =
    clerkUser.emailAddresses[0]?.emailAddress?.trim().toLowerCase() || "";
  const isAllowlisted =
    Boolean(primaryEmail) && getAllowlistedAdminEmails().includes(primaryEmail);

  const conditions = [eq(users.clerkId, clerkUser.id)];
  if (primaryEmail) {
    conditions.push(ilike(users.email, primaryEmail));
  }

  const matched = await db
    .select()
    .from(users)
    .where(or(...conditions));

  let adminUser = matched.find((u) => u.role === "admin") || matched[0];

  if (!adminUser && isAllowlisted) {
    const fullName =
      [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
      primaryEmail.split("@")[0] ||
      "Platform Admin";

    const [created] = await db
      .insert(users)
      .values({
        clerkId: clerkUser.id,
        email: primaryEmail,
        fullName,
        role: "admin",
      })
      .returning();

    adminUser = created;
  } else if (adminUser && isAllowlisted && adminUser.role !== "admin") {
    const [promoted] = await db
      .update(users)
      .set({ role: "admin", clerkId: clerkUser.id })
      .where(eq(users.id, adminUser.id))
      .returning();

    adminUser = promoted;
  }

  if (!adminUser || (adminUser.role !== "admin" && !isAllowlisted)) {
    throw new Error("Forbidden: Platform administrator access required.");
  }

  return adminUser;
}

export interface AdminUserRow {
  id: string;
  clerkId: string | null;
  email: string;
  fullName: string;
  role: PlatformRole;
  agencyName: string | null;
  phone: string | null;
  phoneNumber: string | null;
  claimCode: string | null;
  createdAt: Date;
  ownedPropertiesCount: number;
  managedPropertiesCount: number;
  activeLeasesCount: number;
}

export interface AdminPropertyRow {
  id: string;
  title: string;
  buildingName: string | null;
  unitNumber: string | null;
  category: string;
  subType: string;
  pricePerMonth: number;
  location: string;
  isAvailable: boolean;
  isVerified: boolean;
  imageUrl: string | null;
  createdAt: Date;
  landlordId: string;
  landlordName: string;
  landlordEmail: string;
  agentId: string | null;
  agentName: string | null;
}

export interface AdminPaymentRow {
  id: string;
  amountPaid: number;
  paymentDate: Date;
  paymentMethod: string;
  referenceNumber: string | null;
  status: string;
  propertyTitle: string;
  buildingName: string | null;
  unitNumber: string | null;
  tenantName: string;
  landlordName: string;
}

export interface AdminDisputeRow {
  leaseId: string;
  status: string;
  terminationReason: string | null;
  moveOutDate: Date | null;
  rentAmount: number;
  propertyTitle: string;
  buildingName: string | null;
  unitNumber: string | null;
  tenantName: string;
  tenantPhone: string | null;
  landlordName: string;
}

export interface AdminDashboardData {
  currentAdminId: string;
  stats: {
    totalUsers: number;
    landlordsCount: number;
    agentsCount: number;
    tenantsCount: number;
    adminsCount: number;
    shadowProfilesCount: number;
    totalProperties: number;
    availableProperties: number;
    verifiedProperties: number;
    activeLeasesCount: number;
    verifiedRentVolume: number;
    pendingPaymentsVolume: number;
    pendingPaymentsCount: number;
    openTicketsCount: number;
    pendingToursCount: number;
  };
  users: AdminUserRow[];
  properties: AdminPropertyRow[];
  recentPayments: AdminPaymentRow[];
  activeDisputes: AdminDisputeRow[];
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const currentAdmin = await requireAdmin();

  const [
    allUsers,
    allProperties,
    allLeases,
    allPayments,
    openTicketRows,
    pendingTourRows,
  ] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(properties).orderBy(desc(properties.createdAt)),
    db.select().from(leases).orderBy(desc(leases.createdAt)),
    db
      .select({
        id: payments.id,
        leaseId: payments.leaseId,
        amountPaid: payments.amountPaid,
        paymentDate: payments.paymentDate,
        paymentMethod: payments.paymentMethod,
        referenceNumber: payments.referenceNumber,
        status: payments.status,
      })
      .from(payments)
      .orderBy(desc(payments.paymentDate)),
    db
      .select({ count: sql<number>`count(*)` })
      .from(maintenanceTickets)
      .where(inArray(maintenanceTickets.status, ["open", "in_progress"])),
    db
      .select({ count: sql<number>`count(*)` })
      .from(tourRequests)
      .where(eq(tourRequests.status, "pending")),
  ]);

  const userById = new Map<string, (typeof allUsers)[number]>(
    allUsers.map((u) => [u.id, u])
  );
  const propertyById = new Map<string, (typeof allProperties)[number]>(
    allProperties.map((p) => [p.id, p])
  );
  const leaseById = new Map<string, (typeof allLeases)[number]>(
    allLeases.map((l) => [l.id, l])
  );

  // Aggregate per-user counts
  const ownedPropsCount = new Map<string, number>();
  const managedPropsCount = new Map<string, number>();
  const activeLeaseCount = new Map<string, number>();

  for (const prop of allProperties) {
    ownedPropsCount.set(
      prop.landlordId,
      (ownedPropsCount.get(prop.landlordId) || 0) + 1
    );
    if (prop.agentId) {
      managedPropsCount.set(
        prop.agentId,
        (managedPropsCount.get(prop.agentId) || 0) + 1
      );
    }
  }

  for (const lease of allLeases) {
    if (
      ["active", "move_out_pending", "eviction_notice"].includes(lease.status)
    ) {
      activeLeaseCount.set(
        lease.tenantId,
        (activeLeaseCount.get(lease.tenantId) || 0) + 1
      );
    }
  }

  const userRows: AdminUserRow[] = allUsers.map((u) => ({
    id: u.id,
    clerkId: u.clerkId,
    email: u.email,
    fullName: u.fullName,
    role: (u.role || "landlord") as PlatformRole,
    agencyName: u.agencyName,
    phone: u.phone,
    phoneNumber: u.phoneNumber,
    claimCode: u.claimCode,
    createdAt: u.createdAt,
    ownedPropertiesCount: ownedPropsCount.get(u.id) || 0,
    managedPropertiesCount: managedPropsCount.get(u.id) || 0,
    activeLeasesCount: activeLeaseCount.get(u.id) || 0,
  }));

  const propertyRows: AdminPropertyRow[] = allProperties.map((p) => {
    const landlord = userById.get(p.landlordId);
    const agent = p.agentId ? userById.get(p.agentId) : undefined;
    return {
      id: p.id,
      title: p.title,
      buildingName: p.buildingName,
      unitNumber: p.unitNumber,
      category: p.category,
      subType: p.subType,
      pricePerMonth: p.pricePerMonth,
      location: p.location,
      isAvailable: p.isAvailable,
      isVerified: p.isVerified,
      imageUrl: p.imageUrl,
      createdAt: p.createdAt,
      landlordId: p.landlordId,
      landlordName: landlord?.fullName || "Unknown Owner",
      landlordEmail: landlord?.email || "",
      agentId: p.agentId,
      agentName: agent?.fullName || null,
    };
  });

  let verifiedRentVolume = 0;
  let pendingPaymentsVolume = 0;
  let pendingPaymentsCount = 0;

  for (const pay of allPayments) {
    if (pay.status === "completed") {
      verifiedRentVolume += pay.amountPaid;
    } else if (pay.status === "pending") {
      pendingPaymentsVolume += pay.amountPaid;
      pendingPaymentsCount += 1;
    }
  }

  const recentPayments: AdminPaymentRow[] = allPayments.slice(0, 35).map((pay) => {
    const lease = leaseById.get(pay.leaseId);
    const prop = lease ? propertyById.get(lease.propertyId) : undefined;
    const tenant = lease ? userById.get(lease.tenantId) : undefined;
    const landlord = lease ? userById.get(lease.landlordId) : undefined;

    return {
      id: pay.id,
      amountPaid: pay.amountPaid,
      paymentDate: pay.paymentDate,
      paymentMethod: pay.paymentMethod,
      referenceNumber: pay.referenceNumber,
      status: pay.status,
      propertyTitle: prop?.title || "Unit",
      buildingName: prop?.buildingName || null,
      unitNumber: prop?.unitNumber || null,
      tenantName: tenant?.fullName || "Tenant",
      landlordName: landlord?.fullName || "Landlord",
    };
  });

  const activeDisputes: AdminDisputeRow[] = allLeases
    .filter((l) =>
      ["eviction_notice", "move_out_pending", "early_termination_offered"].includes(
        l.status
      )
    )
    .map((l) => {
      const prop = propertyById.get(l.propertyId);
      const tenant = userById.get(l.tenantId);
      const landlord = userById.get(l.landlordId);
      return {
        leaseId: l.id,
        status: l.status,
        terminationReason: l.terminationReason,
        moveOutDate: l.moveOutDate,
        rentAmount: l.rentAmount,
        propertyTitle: prop?.title || "Property",
        buildingName: prop?.buildingName || null,
        unitNumber: prop?.unitNumber || null,
        tenantName: tenant?.fullName || "Tenant",
        tenantPhone: tenant?.phoneNumber || tenant?.phone || null,
        landlordName: landlord?.fullName || "Landlord",
      };
    });

  return {
    currentAdminId: currentAdmin.id,
    stats: {
      totalUsers: allUsers.length,
      landlordsCount: allUsers.filter((u) => u.role === "landlord").length,
      agentsCount: allUsers.filter((u) => u.role === "agent").length,
      tenantsCount: allUsers.filter((u) => u.role === "tenant").length,
      adminsCount: allUsers.filter((u) => u.role === "admin").length,
      shadowProfilesCount: allUsers.filter(
        (u) => !u.clerkId || u.clerkId.startsWith("pending_")
      ).length,
      totalProperties: allProperties.length,
      availableProperties: allProperties.filter((p) => p.isAvailable).length,
      verifiedProperties: allProperties.filter((p) => p.isVerified).length,
      activeLeasesCount: allLeases.filter((l) =>
        ["active", "move_out_pending", "eviction_notice"].includes(l.status)
      ).length,
      verifiedRentVolume,
      pendingPaymentsVolume,
      pendingPaymentsCount,
      openTicketsCount: Number(openTicketRows[0]?.count || 0),
      pendingToursCount: Number(pendingTourRows[0]?.count || 0),
    },
    users: userRows,
    properties: propertyRows,
    recentPayments,
    activeDisputes,
  };
}

export async function adminUpdateUserRole(
  targetUserId: string,
  newRole: PlatformRole
) {
  const currentAdmin = await requireAdmin();

  if (targetUserId === currentAdmin.id && newRole !== "admin") {
    throw new Error("You cannot remove your own admin privileges.");
  }

  await db
    .update(users)
    .set({ role: newRole })
    .where(eq(users.id, targetUserId));

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function adminDeleteUser(targetUserId: string) {
  const currentAdmin = await requireAdmin();

  if (targetUserId === currentAdmin.id) {
    throw new Error("You cannot delete your own active admin account.");
  }

  await db.delete(users).where(eq(users.id, targetUserId));

  revalidatePath("/admin");
  return { success: true };
}

export async function adminTogglePropertyVerified(
  propertyId: string,
  isVerified: boolean
) {
  await requireAdmin();

  await db
    .update(properties)
    .set({ isVerified })
    .where(eq(properties.id, propertyId));

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/properties/${propertyId}`);
  return { success: true };
}

export async function adminTogglePropertyAvailability(
  propertyId: string,
  isAvailable: boolean
) {
  await requireAdmin();

  await db
    .update(properties)
    .set({ isAvailable })
    .where(eq(properties.id, propertyId));

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/properties/${propertyId}`);
  return { success: true };
}

export async function adminDeleteProperty(propertyId: string) {
  await requireAdmin();

  await db.delete(properties).where(eq(properties.id, propertyId));

  revalidatePath("/admin");
  revalidatePath("/");
  return { success: true };
}

export async function adminSendBroadcast(payload: {
  audience: "all" | "managers" | "tenants";
  title: string;
  message: string;
  link?: string;
}) {
  await requireAdmin();

  const title = payload.title.trim();
  const message = payload.message.trim();
  if (!title || !message) {
    throw new Error("Broadcast title and message are required.");
  }

  const allUsers = await db
    .select({ id: users.id, role: users.role, clerkId: users.clerkId })
    .from(users);

  // Only send to claimed/real user accounts
  const claimedUsers = allUsers.filter(
    (u) => u.clerkId && !u.clerkId.startsWith("pending_")
  );

  const recipients = claimedUsers.filter((u) => {
    if (payload.audience === "managers") {
      return u.role === "landlord" || u.role === "agent";
    }
    if (payload.audience === "tenants") {
      return u.role === "tenant";
    }
    return true;
  });

  if (recipients.length === 0) {
    throw new Error("No active user accounts matched the selected audience.");
  }

  const batch: CreateNotificationInput[] = recipients.map((u) => ({
    userId: u.id,
    type: "general",
    title,
    message,
    link: payload.link?.trim() || "/dashboard",
  }));

  await createNotificationsBatch(batch);

  return { success: true, recipientCount: recipients.length };
}