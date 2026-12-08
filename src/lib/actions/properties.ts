"use server";

import { db } from "../../db";
import { properties } from "../../db/schema/properties";
import { users } from "../../db/schema/users";
import { currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { desc, eq, and, ilike, lte, or } from "drizzle-orm";
import { findOrCreateShadowUser, syncAndClaimClerkUser } from "./shadow-users";

// Helper: Ensure logged-in user exists in Neon and holds landlord/agent privileges
async function ensureManagerUser(isManagedOnBehalf: boolean) {
  const clerkUser = await currentUser();
  if (!clerkUser) {
    throw new Error("Unauthorized: You must be logged in to post a property.");
  }

  const targetRole = isManagedOnBehalf ? "agent" : "landlord";
  const databaseUser = await syncAndClaimClerkUser(clerkUser);

  if (
    databaseUser.role === "tenant" ||
    (isManagedOnBehalf && databaseUser.role !== "agent")
  ) {
    const [updated] = await db
      .update(users)
      .set({ role: targetRole })
      .where(eq(users.id, databaseUser.id))
      .returning();
    return updated;
  }

  return databaseUser;
}

// Helper: Resolve beneficial owner (existing owner ID or new/existing Shadow Profile)
async function resolveOwnerForProperty(params: {
  managerUser: typeof users.$inferSelect;
  isManagedOnBehalf: boolean;
  existingOwnerId?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
  ownerPhone?: string | null;
  rawFeePercent?: string | number | null;
}) {
  if (!params.isManagedOnBehalf) {
    return {
      landlordId: params.managerUser.id,
      agentId: null as string | null,
      agencyFeePercent: 0,
    };
  }

  const parsedFee =
    typeof params.rawFeePercent === "number"
      ? params.rawFeePercent
      : parseInt((params.rawFeePercent || "0").toString(), 10);
  const agencyFeePercent = Math.max(0, Math.min(100, isNaN(parsedFee) ? 0 : parsedFee));

  // Case A: Agent selected an existing client landlord from dropdown
  if (params.existingOwnerId && params.existingOwnerId.trim() !== "") {
    if (params.existingOwnerId === params.managerUser.id) {
      throw new Error(
        "You selected yourself as the owner. Uncheck Agent Mode if you own this building directly."
      );
    }

    const [existingOwner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, params.existingOwnerId))
      .limit(1);

    if (!existingOwner) {
      throw new Error("Selected property owner was not found.");
    }

    return {
      landlordId: existingOwner.id,
      agentId: params.managerUser.id,
      agencyFeePercent,
    };
  }

  // Case B: Create or match a Shadow Owner by Name + Phone/Email
  const ownerName = (params.ownerName || "").trim();
  const ownerEmail = (params.ownerEmail || "").trim().toLowerCase();
  const ownerPhone = (params.ownerPhone || "").trim();

  if (!ownerName) {
    throw new Error("Property owner's full name is required in Agent Mode.");
  }
  if (!ownerPhone && !ownerEmail) {
    throw new Error("Enter at least the property owner's phone number or email address.");
  }
  if (ownerEmail && ownerEmail === params.managerUser.email.toLowerCase()) {
    throw new Error(
      "You entered your own email as the property owner. Uncheck Agent Mode if you own this property."
    );
  }

  const { user: ownerRecord } = await findOrCreateShadowUser({
    fullName: ownerName,
    email: ownerEmail || null,
    phoneNumber: ownerPhone || null,
    targetRole: "landlord",
  });

  if (ownerRecord.id === params.managerUser.id) {
    throw new Error(
      "The phone number or email entered matches your own account. Uncheck Agent Mode if you own this property."
    );
  }

  return {
    landlordId: ownerRecord.id,
    agentId: params.managerUser.id,
    agencyFeePercent,
  };
}

// --- 1. READ ACTION (For the Homepage with Search) ---
export async function getAvailableProperties(filters?: {
  query?: string;
  maxPrice?: number;
  category?: string;
}) {
  try {
    const baseCondition = eq(properties.isAvailable, true);
    let finalConditions = baseCondition;

    if (filters) {
      const { query, maxPrice, category } = filters;
      const queryConditions = [];

      if (query) {
        queryConditions.push(
          or(
            ilike(properties.title, `%${query}%`),
            ilike(properties.location, `%${query}%`),
            ilike(properties.buildingName, `%${query}%`)
          )
        );
      }

      if (maxPrice) {
        queryConditions.push(lte(properties.pricePerMonth, maxPrice));
      }

      if (category) {
        queryConditions.push(eq(properties.category, category));
      }

      if (queryConditions.length > 0) {
        finalConditions = and(baseCondition, ...queryConditions);
      }
    }

    const data = await db
      .select()
      .from(properties)
      .where(finalConditions)
      .orderBy(desc(properties.createdAt));

    return data;
  } catch (error) {
    console.error("Database connection error:", error);
    return [];
  }
}

// --- 2. WRITE ACTION: Single Property Listing ---
export async function createProperty(formData: FormData) {
  const isManagedOnBehalf = formData.get("isManagedOnBehalf") === "true";
  const databaseUser = await ensureManagerUser(isManagedOnBehalf);

  const { landlordId, agentId, agencyFeePercent } = await resolveOwnerForProperty({
    managerUser: databaseUser,
    isManagedOnBehalf,
    existingOwnerId: formData.get("existingOwnerId") as string,
    ownerName: formData.get("ownerName") as string,
    ownerEmail: formData.get("ownerEmail") as string,
    ownerPhone: formData.get("ownerPhone") as string,
    rawFeePercent: formData.get("agencyFeePercent") as string,
  });

  const title = (formData.get("title") as string).trim();
  const buildingName = (formData.get("buildingName") as string || "").trim() || null;
  const unitNumber = (formData.get("unitNumber") as string || "").trim() || null;
  const location = (formData.get("location") as string).trim();
  const price = parseInt(formData.get("pricePerMonth") as string, 10);
  const description = (formData.get("description") as string || "").trim() || null;

  const category = (formData.get("category") as string) || "Residential";
  const subType = (formData.get("subType") as string) || "Apartment";
  const imageUrl = (formData.get("imageUrl") as string) || null;
  const initialStatus = (formData.get("initialStatus") as string) || "vacant";

  let galleryUrls: string[] = [];
  const galleryData = formData.getAll("gallery");

  if (galleryData.length > 0) {
    if (
      galleryData.length === 1 &&
      typeof galleryData[0] === "string" &&
      galleryData[0].startsWith("[")
    ) {
      try {
        galleryUrls = JSON.parse(galleryData[0]);
      } catch {
        galleryUrls = [galleryData[0]];
      }
    } else {
      galleryUrls = galleryData.map((val) => val.toString());
    }
  }

  await db.insert(properties).values({
    landlordId,
    agentId,
    agencyFeePercent,
    buildingName,
    unitNumber,
    title,
    category,
    subType,
    location,
    pricePerMonth: price,
    description,
    imageUrl,
    gallery: galleryUrls,
    isAvailable: initialStatus !== "occupied",
  });

  revalidatePath("/mgmt/properties/new");
  revalidatePath("/mgmt/dashboard");
  revalidatePath("/");
}

// --- 3. WRITE ACTION: Bulk Building Door Creation ---
export async function bulkCreateProperties(payload: {
  buildingName: string;
  location: string;
  category: string;
  subType: string;
  description?: string;
  imageUrl?: string;
  gallery?: string[];
  isManagedOnBehalf: boolean;
  existingOwnerId?: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  agencyFeePercent?: number;
  units: {
    unitNumber: string;
    rentAmount: number;
    status: "vacant" | "occupied";
  }[];
}) {
  const buildingName = payload.buildingName.trim();
  const location = payload.location.trim();

  if (!buildingName) throw new Error("Building or plot name is required.");
  if (!location) throw new Error("Building location is required.");
  if (!payload.units || payload.units.length === 0) {
    throw new Error("Add at least one door before creating building units.");
  }
  if (payload.units.length > 150) {
    throw new Error("Please create up to 150 doors per batch.");
  }

  const databaseUser = await ensureManagerUser(payload.isManagedOnBehalf);

  const { landlordId, agentId, agencyFeePercent } = await resolveOwnerForProperty({
    managerUser: databaseUser,
    isManagedOnBehalf: payload.isManagedOnBehalf,
    existingOwnerId: payload.existingOwnerId,
    ownerName: payload.ownerName,
    ownerEmail: payload.ownerEmail,
    ownerPhone: payload.ownerPhone,
    rawFeePercent: payload.agencyFeePercent ?? 10,
  });

  const rowsToInsert = payload.units.map((unit) => {
    const cleanDoor = unit.unitNumber.trim();
    if (!cleanDoor) {
      throw new Error("Every row must have a valid door number.");
    }
    const rent = Number(unit.rentAmount);
    if (isNaN(rent) || rent <= 0) {
      throw new Error(`Invalid monthly rent for Door ${cleanDoor}.`);
    }

    return {
      landlordId,
      agentId,
      agencyFeePercent,
      buildingName,
      unitNumber: cleanDoor,
      title: `${buildingName} - Door ${cleanDoor}`,
      category: payload.category || "Residential",
      subType: payload.subType || "Apartment",
      location,
      pricePerMonth: Math.round(rent),
      description: payload.description?.trim() || null,
      imageUrl: payload.imageUrl || null,
      gallery: payload.gallery || [],
      isAvailable: unit.status === "vacant",
    };
  });

  await db.insert(properties).values(rowsToInsert);

  revalidatePath("/mgmt/properties/new");
  revalidatePath("/mgmt/dashboard");
  revalidatePath("/");

  return { success: true, count: rowsToInsert.length };
}

// --- 4. READ ACTION: Distinct Client Owners for Selector Dropdown ---
export async function getManagedOwnersForSelector() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id))
      .limit(1);

    if (!dbUser) return [];

    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        phoneNumber: users.phoneNumber,
      })
      .from(properties)
      .innerJoin(users, eq(properties.landlordId, users.id))
      .where(eq(properties.agentId, dbUser.id));

    const uniqueMap = new Map<
      string,
      { id: string; fullName: string; email: string; phoneNumber: string | null }
    >();
    for (const r of rows) {
      if (!uniqueMap.has(r.id)) {
        uniqueMap.set(r.id, r);
      }
    }

    return Array.from(uniqueMap.values());
  } catch (error) {
    console.error("Failed to fetch managed owners:", error);
    return [];
  }
}

// --- 5. READ ACTION (For Landlord & Agent Dashboards) ---
export async function getLandlordProperties() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) return [];

    const existingUsers = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));

    const currentUserId = existingUsers[0]?.id;
    if (!currentUserId) return [];

    const data = await db
      .select({
        id: properties.id,
        landlordId: properties.landlordId,
        agentId: properties.agentId,
        agencyFeePercent: properties.agencyFeePercent,
        buildingName: properties.buildingName,
        unitNumber: properties.unitNumber,
        title: properties.title,
        description: properties.description,
        category: properties.category,
        subType: properties.subType,
        imageUrl: properties.imageUrl,
        gallery: properties.gallery,
        pricePerMonth: properties.pricePerMonth,
        location: properties.location,
        isAvailable: properties.isAvailable,
        createdAt: properties.createdAt,
        ownerName: users.fullName,
        ownerEmail: users.email,
      })
      .from(properties)
      .leftJoin(users, eq(properties.landlordId, users.id))
      .where(
        or(
          eq(properties.landlordId, currentUserId),
          eq(properties.agentId, currentUserId)
        )
      )
      .orderBy(desc(properties.createdAt));

    return data;
  } catch (error) {
    console.error("Failed to fetch management properties:", error);
    return [];
  }
}

// --- 6. DELETE ACTION ---
export async function deleteProperty(propertyId: string) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const existingUsers = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id));

  const currentUserId = existingUsers[0]?.id;
  if (!currentUserId) throw new Error("User not found");

  await db.delete(properties).where(
    and(
      eq(properties.id, propertyId),
      or(
        eq(properties.landlordId, currentUserId),
        eq(properties.agentId, currentUserId)
      )
    )
  );

  revalidatePath("/mgmt/dashboard");
  revalidatePath("/");
}

// --- 7. UPDATE ACTION ---
export async function updateProperty(propertyId: string, formData: FormData) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const existingUsers = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id));

  const currentUserId = existingUsers[0]?.id;
  if (!currentUserId) throw new Error("User not found");

  const title = formData.get("title") as string;
  const location = formData.get("location") as string;
  const price = parseInt(formData.get("pricePerMonth") as string, 10);
  const description = formData.get("description") as string;

  const category = formData.get("category") as string;
  const subType = formData.get("subType") as string;
  const imageUrl = formData.get("imageUrl") as string;
  const rawFee = formData.get("agencyFeePercent");

  let galleryUrls: string[] = [];
  const galleryData = formData.getAll("gallery");

  if (galleryData.length > 0) {
    if (
      galleryData.length === 1 &&
      typeof galleryData[0] === "string" &&
      galleryData[0].startsWith("[")
    ) {
      try {
        galleryUrls = JSON.parse(galleryData[0]);
      } catch {
        galleryUrls = [galleryData[0]];
      }
    } else {
      galleryUrls = galleryData.map((val) => val.toString());
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updateData: any = {
    title,
    location,
    pricePerMonth: price,
    description,
  };

  if (category) updateData.category = category;
  if (subType) updateData.subType = subType;
  if (imageUrl) updateData.imageUrl = imageUrl;
  if (galleryUrls.length > 0) updateData.gallery = galleryUrls;
  if (rawFee !== null && rawFee !== "") {
    const parsedFee = parseInt(rawFee.toString(), 10);
    if (!isNaN(parsedFee)) {
      updateData.agencyFeePercent = Math.max(0, Math.min(100, parsedFee));
    }
  }

  await db
    .update(properties)
    .set(updateData)
    .where(
      and(
        eq(properties.id, propertyId),
        or(
          eq(properties.landlordId, currentUserId),
          eq(properties.agentId, currentUserId)
        )
      )
    );

  revalidatePath("/mgmt/dashboard");
  revalidatePath("/");
}

// --- 8. READ SINGLE ACTION (For the Edit Page) ---
export async function getPropertyById(propertyId: string) {
  try {
    const data = await db
      .select()
      .from(properties)
      .where(eq(properties.id, propertyId));

    return data[0] || null;
  } catch (error) {
    console.error("Failed to fetch single property:", error);
    return null;
  }
}

// --- 9. TOGGLE STATUS ACTION (For the Availability Toggle) ---
export async function updatePropertyStatus(
  propertyId: string,
  isAvailable: boolean
) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const existingUsers = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id));

  const currentUserId = existingUsers[0]?.id;
  if (!currentUserId) throw new Error("User not found");

  await db
    .update(properties)
    .set({ isAvailable })
    .where(
      and(
        eq(properties.id, propertyId),
        or(
          eq(properties.landlordId, currentUserId),
          eq(properties.agentId, currentUserId)
        )
      )
    );

  revalidatePath("/mgmt/dashboard");
  revalidatePath("/");
}