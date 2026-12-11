"use server";

import { db } from "@/db";
import { users } from "@/db/schema/users";
import { properties } from "@/db/schema/properties";
import { leases } from "@/db/schema/leases";
import { payments } from "@/db/schema/payments";
import { maintenanceTickets } from "@/db/schema/maintenance_tickets";
import { tourRequests } from "@/db/schema/tours";
import { utilityBills } from "@/db/schema/utilities";
import { ownerRemittances } from "@/db/schema/remittances";
import { pushSubscriptions } from "@/db/schema/push_subscriptions";
import { notifications } from "@/db/schema/notifications";
import { currentUser } from "@clerk/nextjs/server";
import { desc, eq, ilike, or, sql } from "drizzle-orm";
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
  hasPushEnabled: boolean;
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
  imageUrl: string | null;
  createdAt: Date;
  landlordId: string;
  landlordName: string;
  landlordEmail: string;
  agentId: string | null;
  agentName: string | null;
  agencyFeePercent: number;
}

export interface AdminLeaseRow {
  id: string;
  status: string;
  rentAmount: number;
  agencyFeePercent: number;
  billingCycle: string;
  leaseDuration: string | null;
  startDate: Date;
  endDate: Date | null;
  moveOutDate: Date | null;
  terminationReason: string | null;
  propertyId: string;
  propertyTitle: string;
  buildingName: string | null;
  unitNumber: string | null;
  location: string;
  tenantName: string;
  tenantPhone: string | null;
  landlordName: string;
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

export interface AdminRemittanceRow {
  id: string;
  amount: number;
  remittanceDate: Date;
  paymentMethod: string;
  referenceNumber: string | null;
  periodLabel: string | null;
  agentName: string;
  landlordName: string;
  propertyTitle: string | null;
}

export interface AdminTicketRow {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  createdAt: Date;
  propertyTitle: string;
  buildingName: string | null;
  unitNumber: string | null;
  location: string;
  tenantName: string;
  tenantPhone: string | null;
  landlordName: string;
}

export interface AdminTourRow {
  id: string;
  status: string;
  tourDate: Date;
  message: string | null;
  tenantName: string;
  tenantEmail: string;
  tenantPhone: string;
  propertyId: string;
  propertyTitle: string;
  buildingName: string | null;
  unitNumber: string | null;
  location: string;
  landlordName: string;
  createdAt: Date;
}

export interface MarketLocationStat {
  location: string;
  totalUnits: number;
  vacantUnits: number;
  occupiedUnits: number;
  occupancyRate: number;
  avgRent: number;
  minRent: number;
  maxRent: number;
  totalMonthlyValue: number;
}

export interface MarketSubTypeStat {
  subType: string;
  category: string;
  totalUnits: number;
  vacantUnits: number;
  occupiedUnits: number;
  occupancyRate: number;
  avgRent: number;
  minRent: number;
  maxRent: number;
}

export interface MonthlyRevenuePoint {
  monthKey: string;
  label: string;
  collected: number;
  pending: number;
  count: number;
}

export interface AdminDashboardData {
  currentAdminId: string;
  stats: {
    totalUsers: number;
    claimedUsersCount: number;
    shadowProfilesCount: number;
    pushDevicesCount: number;
    pushUsersCount: number;
    unreadNotificationsCount: number;
    landlordsCount: number;
    agentsCount: number;
    tenantsCount: number;
    adminsCount: number;
    totalProperties: number;
    availableProperties: number;
    occupiedProperties: number;
    occupancyRatePercent: number;
    distinctBuildingsCount: number;
    standaloneUnitsCount: number;
    totalMonthlyPortfolioValue: number;
    activeMonthlyRentRoll: number;
    avgMarketRent: number;
    medianMarketRent: number;
    activeLeasesCount: number;
    disputesCount: number;
    verifiedRentVolume: number;
    pendingPaymentsVolume: number;
    pendingPaymentsCount: number;
    totalRemittedToOwners: number;
    totalUtilitiesBilled: number;
    openTicketsCount: number;
    emergencyTicketsCount: number;
    totalToursCount: number;
    pendingToursCount: number;
  };
  charts: {
    paymentMethods: {
      mpesa: number;
      bank: number;
      cash: number;
    };
    priceBuckets: {
      label: string;
      count: number;
      vacant: number;
    }[];
    monthlyRevenue: MonthlyRevenuePoint[];
  };
  market: {
    byLocation: MarketLocationStat[];
    bySubType: MarketSubTypeStat[];
  };
  users: AdminUserRow[];
  properties: AdminPropertyRow[];
  leases: AdminLeaseRow[];
  recentPayments: AdminPaymentRow[];
  remittances: AdminRemittanceRow[];
  tickets: AdminTicketRow[];
  tours: AdminTourRow[];
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const currentAdmin = await requireAdmin();

  const [
    allUsers,
    allProperties,
    allLeases,
    allPayments,
    allTickets,
    allTours,
    allUtilities,
    allRemittances,
    allPushSubs,
    unreadNotifRows,
  ] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(properties).orderBy(desc(properties.createdAt)),
    db.select().from(leases).orderBy(desc(leases.createdAt)),
    db.select().from(payments).orderBy(desc(payments.paymentDate)),
    db
      .select()
      .from(maintenanceTickets)
      .orderBy(desc(maintenanceTickets.createdAt)),
    db.select().from(tourRequests).orderBy(desc(tourRequests.createdAt)),
    db.select().from(utilityBills),
    db
      .select()
      .from(ownerRemittances)
      .orderBy(desc(ownerRemittances.remittanceDate)),
    db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions),
    db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(eq(notifications.isRead, false)),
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

  const pushUserSet = new Set<string>(allPushSubs.map((s) => s.userId));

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
    hasPushEnabled: pushUserSet.has(u.id),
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
      imageUrl: p.imageUrl,
      createdAt: p.createdAt,
      landlordId: p.landlordId,
      landlordName: landlord?.fullName || "Unknown Owner",
      landlordEmail: landlord?.email || "",
      agentId: p.agentId,
      agentName: agent?.fullName || null,
      agencyFeePercent: p.agencyFeePercent,
    };
  });

  // Portfolio & Market Analytics
  const availableProperties = allProperties.filter((p) => p.isAvailable).length;
  const occupiedProperties = allProperties.length - availableProperties;
  const occupancyRatePercent =
    allProperties.length > 0
      ? Math.round((occupiedProperties / allProperties.length) * 100)
      : 0;

  const buildingKeys = new Set<string>();
  let standaloneUnitsCount = 0;
  let totalMonthlyPortfolioValue = 0;

  const sortedPrices = allProperties
    .map((p) => p.pricePerMonth)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);

  for (const p of allProperties) {
    totalMonthlyPortfolioValue += p.pricePerMonth;
    const cleanBldg = p.buildingName?.trim();
    if (cleanBldg) {
      buildingKeys.add(`${p.landlordId}::${cleanBldg.toLowerCase()}`);
    } else {
      standaloneUnitsCount += 1;
    }
  }

  const avgMarketRent =
    sortedPrices.length > 0
      ? Math.round(
          sortedPrices.reduce((acc, v) => acc + v, 0) / sortedPrices.length
        )
      : 0;

  const medianMarketRent =
    sortedPrices.length > 0
      ? sortedPrices[Math.floor(sortedPrices.length / 2)]
      : 0;

  // Location Market Breakdown
  const locationMap = new Map<
    string,
    {
      label: string;
      prices: number[];
      vacant: number;
      occupied: number;
    }
  >();

  for (const p of allProperties) {
    const rawLoc = (p.location || "Unspecified").trim();
    const primaryArea = rawLoc.split(",")[0].trim() || rawLoc;
    const key = primaryArea.toLowerCase();

    const entry = locationMap.get(key) || {
      label: primaryArea,
      prices: [],
      vacant: 0,
      occupied: 0,
    };
    entry.prices.push(p.pricePerMonth);
    if (p.isAvailable) {
      entry.vacant += 1;
    } else {
      entry.occupied += 1;
    }
    locationMap.set(key, entry);
  }

  const byLocation: MarketLocationStat[] = Array.from(locationMap.values())
    .map((loc) => {
      const totalUnits = loc.prices.length;
      const sum = loc.prices.reduce((a, b) => a + b, 0);
      return {
        location: loc.label,
        totalUnits,
        vacantUnits: loc.vacant,
        occupiedUnits: loc.occupied,
        occupancyRate:
          totalUnits > 0 ? Math.round((loc.occupied / totalUnits) * 100) : 0,
        avgRent: totalUnits > 0 ? Math.round(sum / totalUnits) : 0,
        minRent: totalUnits > 0 ? Math.min(...loc.prices) : 0,
        maxRent: totalUnits > 0 ? Math.max(...loc.prices) : 0,
        totalMonthlyValue: sum,
      };
    })
    .sort((a, b) => b.totalUnits - a.totalUnits);

  // Unit SubType Market Breakdown
  const subTypeMap = new Map<
    string,
    {
      subType: string;
      category: string;
      prices: number[];
      vacant: number;
      occupied: number;
    }
  >();

  for (const p of allProperties) {
    const st = (p.subType || "Standard").trim();
    const key = `${p.category}::${st.toLowerCase()}`;
    const entry = subTypeMap.get(key) || {
      subType: st,
      category: p.category || "Residential",
      prices: [],
      vacant: 0,
      occupied: 0,
    };
    entry.prices.push(p.pricePerMonth);
    if (p.isAvailable) {
      entry.vacant += 1;
    } else {
      entry.occupied += 1;
    }
    subTypeMap.set(key, entry);
  }

  const bySubType: MarketSubTypeStat[] = Array.from(subTypeMap.values())
    .map((item) => {
      const totalUnits = item.prices.length;
      const sum = item.prices.reduce((a, b) => a + b, 0);
      return {
        subType: item.subType,
        category: item.category,
        totalUnits,
        vacantUnits: item.vacant,
        occupiedUnits: item.occupied,
        occupancyRate:
          totalUnits > 0 ? Math.round((item.occupied / totalUnits) * 100) : 0,
        avgRent: totalUnits > 0 ? Math.round(sum / totalUnits) : 0,
        minRent: totalUnits > 0 ? Math.min(...item.prices) : 0,
        maxRent: totalUnits > 0 ? Math.max(...item.prices) : 0,
      };
    })
    .sort((a, b) => b.totalUnits - a.totalUnits);

  // Price Tier Buckets
  const bucketDefs = [
    { label: "< Ksh 10k", min: 0, max: 9999 },
    { label: "10k – 20k", min: 10000, max: 20000 },
    { label: "20k – 35k", min: 20001, max: 35000 },
    { label: "35k+", min: 35001, max: Number.MAX_SAFE_INTEGER },
  ];

  const priceBuckets = bucketDefs.map((b) => {
    const matchedProps = allProperties.filter(
      (p) => p.pricePerMonth >= b.min && p.pricePerMonth <= b.max
    );
    return {
      label: b.label,
      count: matchedProps.length,
      vacant: matchedProps.filter((p) => p.isAvailable).length,
    };
  });

  // Leases & Rent Roll
  const activeStatuses = ["active", "move_out_pending", "eviction_notice"];
  const activeLeases = allLeases.filter((l) =>
    activeStatuses.includes(l.status)
  );
  const activeMonthlyRentRoll = activeLeases.reduce(
    (sum, l) => sum + (l.rentAmount || 0),
    0
  );

  const leaseRows: AdminLeaseRow[] = allLeases.map((l) => {
    const prop = propertyById.get(l.propertyId);
    const tenant = userById.get(l.tenantId);
    const landlord = userById.get(l.landlordId);
    const agent = l.agentId ? userById.get(l.agentId) : undefined;
    return {
      id: l.id,
      status: l.status,
      rentAmount: l.rentAmount,
      agencyFeePercent: l.agencyFeePercent,
      billingCycle: l.billingCycle,
      leaseDuration: l.leaseDuration,
      startDate: l.startDate,
      endDate: l.endDate,
      moveOutDate: l.moveOutDate,
      terminationReason: l.terminationReason,
      propertyId: l.propertyId,
      propertyTitle: prop?.title || "Unit",
      buildingName: prop?.buildingName || null,
      unitNumber: prop?.unitNumber || null,
      location: prop?.location || "",
      tenantName: tenant?.fullName || "Tenant",
      tenantPhone: tenant?.phoneNumber || tenant?.phone || null,
      landlordName: landlord?.fullName || "Landlord",
      agentName: agent?.fullName || null,
    };
  });

  // Payments & Monthly Revenue Series (last 6 months)
  let verifiedRentVolume = 0;
  let pendingPaymentsVolume = 0;
  let pendingPaymentsCount = 0;
  let mpesaVolume = 0;
  let bankVolume = 0;
  let cashVolume = 0;

  const now = new Date();
  const monthBuckets: MonthlyRevenuePoint[] = [];
  const monthBucketMap = new Map<string, MonthlyRevenuePoint>();

  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      timeZone: "UTC",
    });
    const pt: MonthlyRevenuePoint = {
      monthKey: key,
      label,
      collected: 0,
      pending: 0,
      count: 0,
    };
    monthBuckets.push(pt);
    monthBucketMap.set(key, pt);
  }

  for (const pay of allPayments) {
    const monthKey = new Date(pay.paymentDate).toISOString().slice(0, 7);
    const bucket = monthBucketMap.get(monthKey);

    if (pay.status === "completed") {
      verifiedRentVolume += pay.amountPaid;
      if (pay.paymentMethod === "m-pesa") mpesaVolume += pay.amountPaid;
      else if (pay.paymentMethod === "bank_transfer")
        bankVolume += pay.amountPaid;
      else cashVolume += pay.amountPaid;

      if (bucket) {
        bucket.collected += pay.amountPaid;
        bucket.count += 1;
      }
    } else if (pay.status === "pending") {
      pendingPaymentsVolume += pay.amountPaid;
      pendingPaymentsCount += 1;
      if (bucket) {
        bucket.pending += pay.amountPaid;
      }
    }
  }

  const recentPayments: AdminPaymentRow[] = allPayments.slice(0, 40).map((pay) => {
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

  // Remittances & Utilities Totals
  const totalRemittedToOwners = allRemittances.reduce(
    (sum, r) => sum + (r.amount || 0),
    0
  );
  const totalUtilitiesBilled = allUtilities.reduce(
    (sum, u) => sum + (u.totalUtilityAmount || 0),
    0
  );

  const remittanceRows: AdminRemittanceRow[] = allRemittances
    .slice(0, 25)
    .map((r) => {
      const agent = userById.get(r.agentId);
      const landlord = userById.get(r.landlordId);
      const prop = r.propertyId ? propertyById.get(r.propertyId) : undefined;
      return {
        id: r.id,
        amount: r.amount,
        remittanceDate: r.remittanceDate,
        paymentMethod: r.paymentMethod,
        referenceNumber: r.referenceNumber,
        periodLabel: r.periodLabel,
        agentName: agent?.agencyName || agent?.fullName || "Agent",
        landlordName: landlord?.fullName || "Owner",
        propertyTitle: prop ? prop.buildingName || prop.title : null,
      };
    });

  // Maintenance Tickets
  const ticketRows: AdminTicketRow[] = allTickets.map((t) => {
    const prop = propertyById.get(t.propertyId);
    const tenant = userById.get(t.tenantId);
    const landlord = prop ? userById.get(prop.landlordId) : undefined;
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      createdAt: t.createdAt,
      propertyTitle: prop?.title || "Unit",
      buildingName: prop?.buildingName || null,
      unitNumber: prop?.unitNumber || null,
      location: prop?.location || "",
      tenantName: tenant?.fullName || "Tenant",
      tenantPhone: tenant?.phoneNumber || tenant?.phone || null,
      landlordName: landlord?.fullName || "Owner",
    };
  });

  // Tour Requests
  const tourRows: AdminTourRow[] = allTours.map((tr) => {
    const prop = propertyById.get(tr.propertyId);
    const landlord = userById.get(tr.landlordId);
    return {
      id: tr.id,
      status: tr.status,
      tourDate: tr.tourDate,
      message: tr.message,
      tenantName: tr.tenantName,
      tenantEmail: tr.tenantEmail,
      tenantPhone: tr.tenantPhone,
      propertyId: tr.propertyId,
      propertyTitle: prop?.title || "Property",
      buildingName: prop?.buildingName || null,
      unitNumber: prop?.unitNumber || null,
      location: prop?.location || "",
      landlordName: landlord?.fullName || "Owner",
      createdAt: tr.createdAt,
    };
  });

  const shadowProfilesCount = allUsers.filter(
    (u) => !u.clerkId || u.clerkId.startsWith("pending_")
  ).length;
  const claimedUsersCount = allUsers.length - shadowProfilesCount;

  const openTickets = allTickets.filter((t) =>
    ["open", "in_progress"].includes(t.status)
  );
  const disputesCount = allLeases.filter((l) =>
    ["eviction_notice", "move_out_pending", "early_termination_offered"].includes(
      l.status
    )
  ).length;

  return {
    currentAdminId: currentAdmin.id,
    stats: {
      totalUsers: allUsers.length,
      claimedUsersCount,
      shadowProfilesCount,
      pushDevicesCount: allPushSubs.length,
      pushUsersCount: pushUserSet.size,
      unreadNotificationsCount: Number(unreadNotifRows[0]?.count || 0),
      landlordsCount: allUsers.filter((u) => u.role === "landlord").length,
      agentsCount: allUsers.filter((u) => u.role === "agent").length,
      tenantsCount: allUsers.filter((u) => u.role === "tenant").length,
      adminsCount: allUsers.filter((u) => u.role === "admin").length,
      totalProperties: allProperties.length,
      availableProperties,
      occupiedProperties,
      occupancyRatePercent,
      distinctBuildingsCount: buildingKeys.size,
      standaloneUnitsCount,
      totalMonthlyPortfolioValue,
      activeMonthlyRentRoll,
      avgMarketRent,
      medianMarketRent,
      activeLeasesCount: activeLeases.length,
      disputesCount,
      verifiedRentVolume,
      pendingPaymentsVolume,
      pendingPaymentsCount,
      totalRemittedToOwners,
      totalUtilitiesBilled,
      openTicketsCount: openTickets.length,
      emergencyTicketsCount: openTickets.filter(
        (t) => t.priority === "emergency" || t.priority === "high"
      ).length,
      totalToursCount: allTours.length,
      pendingToursCount: allTours.filter((tr) => tr.status === "pending").length,
    },
    charts: {
      paymentMethods: {
        mpesa: mpesaVolume,
        bank: bankVolume,
        cash: cashVolume,
      },
      priceBuckets,
      monthlyRevenue: monthBuckets,
    },
    market: {
      byLocation,
      bySubType,
    },
    users: userRows,
    properties: propertyRows,
    leases: leaseRows,
    recentPayments,
    remittances: remittanceRows,
    tickets: ticketRows,
    tours: tourRows,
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

export async function adminUpdateTicketStatus(
  ticketId: string,
  status: "open" | "in_progress" | "resolved"
) {
  await requireAdmin();

  await db
    .update(maintenanceTickets)
    .set({ status, updatedAt: new Date() })
    .where(eq(maintenanceTickets.id, ticketId));

  revalidatePath("/admin");
  revalidatePath("/mgmt/maintenance");
  return { success: true };
}

export async function adminUpdateTourStatus(
  tourId: string,
  status: "pending" | "approved" | "declined" | "completed"
) {
  await requireAdmin();

  await db
    .update(tourRequests)
    .set({ status })
    .where(eq(tourRequests.id, tourId));

  revalidatePath("/admin");
  revalidatePath("/mgmt/tours");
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