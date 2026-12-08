"use server";

import { db } from "@/db";
import { users } from "@/db/schema/users";
import { properties } from "@/db/schema/properties";
import { leases } from "@/db/schema/leases";
import { eq, and, or, ilike, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";

/**
 * Internal helper: Normalizes Kenyan phone numbers into canonical 254XXXXXXXXX format.
 * Supports 0712345678, 0112345678, +254712345678, 254712345678, and 712345678.
 */
function normalizeKenyanPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.length === 10 && (digits.startsWith("07") || digits.startsWith("01"))) {
    return `254${digits.slice(1)}`;
  }
  if (digits.length === 12 && (digits.startsWith("2547") || digits.startsWith("2541"))) {
    return digits;
  }
  if (digits.length === 9 && (digits.startsWith("7") || digits.startsWith("1"))) {
    return `254${digits}`;
  }

  return digits.length >= 9 ? digits : null;
}

/**
 * Internal helper: Detects synthetic internal emails generated for phone-only shadow profiles.
 */
function isSyntheticEmail(email?: string | null): boolean {
  if (!email) return true;
  const lower = email.toLowerCase();
  return (
    lower.endsWith("@nyumbahub.local") ||
    lower.endsWith("@placeholder.com") ||
    lower.startsWith("pending_") ||
    lower.startsWith("no-email-")
  );
}

/**
 * Internal helper: Generates a 6-character human-readable claim code (excluding 0/O and 1/I/L).
 */
function generateClaimCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Finds an existing user (claimed or shadow) by email or Kenyan phone number,
 * or creates a new Shadow Profile (clerkId = null) if none exists.
 */
export async function findOrCreateShadowUser(params: {
  fullName: string;
  email?: string | null;
  phoneNumber?: string | null;
  targetRole: "landlord" | "tenant";
}) {
  const cleanName = params.fullName.trim();
  const cleanEmail = (params.email || "").trim().toLowerCase() || null;
  const normalizedPhone = normalizeKenyanPhone(params.phoneNumber);

  if (!cleanName) {
    throw new Error("Full name is required.");
  }
  if (!cleanEmail && !normalizedPhone) {
    throw new Error("Please provide at least a phone number or an email address.");
  }

  const lookupConditions = [];
  if (cleanEmail) {
    lookupConditions.push(ilike(users.email, cleanEmail));
  }
  if (normalizedPhone) {
    lookupConditions.push(eq(users.phoneNumber, normalizedPhone));
  }

  const existingMatches = await db
    .select()
    .from(users)
    .where(or(...lookupConditions));

  if (existingMatches.length > 0) {
    const existing = existingMatches[0];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updates: Record<string, any> = {};

    // Never downgrade an agent or existing landlord
    if (existing.role === "tenant" && params.targetRole === "landlord") {
      updates.role = "landlord";
    }

    // Backfill phone number if missing
    if (!existing.phoneNumber && normalizedPhone) {
      updates.phoneNumber = normalizedPhone;
    }

    // Replace synthetic placeholder email if a real email is now provided
    if (cleanEmail && isSyntheticEmail(existing.email)) {
      updates.email = cleanEmail;
    }

    // Improve generic placeholder names
    if (
      cleanName &&
      (!existing.fullName ||
        existing.fullName === "Resident" ||
        existing.fullName === "Unknown Tenant")
    ) {
      updates.fullName = cleanName;
    }

    if (Object.keys(updates).length > 0) {
      const [updated] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, existing.id))
        .returning();
      return { user: updated, isNew: false };
    }

    return { user: existing, isNew: false };
  }

  // Create a new Shadow Profile with clerkId = null
  const fallbackEmail =
    cleanEmail ||
    `unclaimed-${normalizedPhone || crypto.randomUUID()}@nyumbahub.local`;

  const [created] = await db
    .insert(users)
    .values({
      clerkId: null,
      email: fallbackEmail,
      fullName: cleanName,
      phoneNumber: normalizedPhone,
      claimCode: generateClaimCode(),
      role: params.targetRole,
    })
    .returning();

  return { user: created, isNew: true };
}

/**
 * Syncs a logged-in Clerk user with Neon PostgreSQL, automatically claiming any
 * matching Shadow Profile (by email or phone) so pre-onboarded buildings/leases appear instantly.
 */
export async function syncAndClaimClerkUser(clerkUser: {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  emailAddresses: { emailAddress: string }[];
  phoneNumbers?: { phoneNumber: string }[];
}) {
  // 1. Check for an already-claimed Clerk account
  const [byClerkId] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id))
    .limit(1);

  if (byClerkId) return byClerkId;

  const primaryEmail =
    clerkUser.emailAddresses[0]?.emailAddress?.trim().toLowerCase() || null;
  const rawClerkPhone = clerkUser.phoneNumbers?.[0]?.phoneNumber || null;
  const normalizedPhone = normalizeKenyanPhone(rawClerkPhone);
  const clerkFullName = `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim();

  // 2. Look for an unclaimed Shadow Profile matching email or phone
  const shadowConditions = [];
  if (primaryEmail) {
    shadowConditions.push(ilike(users.email, primaryEmail));
  }
  if (normalizedPhone) {
    shadowConditions.push(eq(users.phoneNumber, normalizedPhone));
  }

  if (shadowConditions.length > 0) {
    const [shadowMatch] = await db
      .select()
      .from(users)
      .where(and(isNull(users.clerkId), or(...shadowConditions)))
      .limit(1);

    if (shadowMatch) {
      const [claimedUser] = await db
        .update(users)
        .set({
          clerkId: clerkUser.id,
          email: primaryEmail || shadowMatch.email,
          phoneNumber: normalizedPhone || shadowMatch.phoneNumber,
          fullName: shadowMatch.fullName || clerkFullName || "Resident",
        })
        .where(eq(users.id, shadowMatch.id))
        .returning();

      return claimedUser;
    }
  }

  // 3. Otherwise create a fresh account
  const [newUser] = await db
    .insert(users)
    .values({
      clerkId: clerkUser.id,
      email: primaryEmail || `no-email-${Date.now()}@placeholder.com`,
      fullName: clerkFullName || "Resident",
      phoneNumber: normalizedPhone,
      role: "tenant",
    })
    .returning();

  return newUser;
}

/**
 * Server Action: Allows a signed-in user to manually claim a Shadow Profile
 * using their Kenyan phone number or 6-character invite code.
 */
export async function claimShadowProfileAction(phoneOrCode: string) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized: Please sign in first.");

  const [liveUser] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id))
    .limit(1);

  if (!liveUser) throw new Error("User profile not found.");

  const trimmed = phoneOrCode.trim();
  if (!trimmed) throw new Error("Please enter a phone number or invite code.");

  const normalizedPhone = normalizeKenyanPhone(trimmed);
  const upperCode = trimmed.toUpperCase();

  const matchConditions = [eq(users.claimCode, upperCode)];
  if (normalizedPhone) {
    matchConditions.push(eq(users.phoneNumber, normalizedPhone));
  }

  const [shadowProfile] = await db
    .select()
    .from(users)
    .where(and(isNull(users.clerkId), or(...matchConditions)))
    .limit(1);

  if (!shadowProfile) {
    throw new Error("No unclaimed property or lease record matched that phone number or code.");
  }

  // Re-link any owned properties and tenant leases onto the live user ID
  await db
    .update(properties)
    .set({ landlordId: liveUser.id })
    .where(eq(properties.landlordId, shadowProfile.id));

  await db
    .update(leases)
    .set({ landlordId: liveUser.id })
    .where(eq(leases.landlordId, shadowProfile.id));

  await db
    .update(leases)
    .set({ tenantId: liveUser.id })
    .where(eq(leases.tenantId, shadowProfile.id));

  // Promote role if the shadow profile was a landlord
  if (liveUser.role === "tenant" && shadowProfile.role === "landlord") {
    await db
      .update(users)
      .set({
        role: "landlord",
        phoneNumber: liveUser.phoneNumber || shadowProfile.phoneNumber,
      })
      .where(eq(users.id, liveUser.id));
  } else if (!liveUser.phoneNumber && shadowProfile.phoneNumber) {
    await db
      .update(users)
      .set({ phoneNumber: shadowProfile.phoneNumber })
      .where(eq(users.id, liveUser.id));
  }

  await db.delete(users).where(eq(users.id, shadowProfile.id));

  revalidatePath("/mgmt/dashboard");
  revalidatePath("/mgmt/finances");
  revalidatePath("/dashboard");

  return { success: true, mergedRole: shadowProfile.role };
}