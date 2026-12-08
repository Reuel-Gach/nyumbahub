"use server";

import { db } from "../../db";
import { properties } from "../../db/schema/properties";
import { users } from "../../db/schema/users";
import { currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { desc, eq, and, ilike, lte, or } from "drizzle-orm";

// --- 1. READ ACTION (For the Homepage with Search) ---
export async function getAvailableProperties(filters?: { query?: string; maxPrice?: number; category?: string }) {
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
            ilike(properties.location, `%${query}%`)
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

// --- 2. WRITE ACTION (Supports Direct Landlords AND Managing Agents) ---
export async function createProperty(formData: FormData) {
  const clerkUser = await currentUser();
  
  if (!clerkUser) {
    throw new Error("Unauthorized: You must be logged in to post a property.");
  }

  const isManagedOnBehalf = formData.get("isManagedOnBehalf") === "true";
  const targetRole = isManagedOnBehalf ? "agent" : "landlord";

  const existingUsers = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id));
    
  let databaseUser = existingUsers[0];

  if (!databaseUser) {
    const primaryEmail = clerkUser.emailAddresses[0]?.emailAddress || "no-email@provided.com";
    const fullName = `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim();

    const insertedUsers = await db.insert(users).values({
      clerkId: clerkUser.id,
      email: primaryEmail,
      fullName: fullName !== "" ? fullName : (isManagedOnBehalf ? "Managing Agent" : "Property Owner"),
      role: targetRole,
    }).returning(); 

    if (!insertedUsers || insertedUsers.length === 0) {
      throw new Error("CRITICAL: Failed to generate user in Neon Database.");
    }

    databaseUser = insertedUsers[0]; 
  } else if (databaseUser.role === "tenant" || (isManagedOnBehalf && databaseUser.role !== "agent")) {
    // Upgrade tenant to landlord/agent, or promote landlord to agent when managing third-party units
    await db.update(users)
      .set({ role: targetRole })
      .where(eq(users.id, databaseUser.id));
      
    databaseUser.role = targetRole;
  }

  // Resolve Owner (Landlord) vs Managing Agent
  let finalLandlordId = databaseUser.id;
  let finalAgentId: string | null = null;
  let agencyFeePercent = 0;

  if (isManagedOnBehalf) {
    const rawOwnerEmail = (formData.get("ownerEmail") as string || "").trim().toLowerCase();
    const ownerName = (formData.get("ownerName") as string || "").trim();
    const parsedFee = parseInt(formData.get("agencyFeePercent") as string || "0", 10);

    if (!rawOwnerEmail || !ownerName) {
      throw new Error("Property owner's full name and email are required when listing as a managing agent.");
    }

    if (rawOwnerEmail === databaseUser.email.toLowerCase()) {
      throw new Error("You entered your own email as the property owner. Uncheck 'Managing on behalf of an owner' if you own this property.");
    }

    agencyFeePercent = Math.max(0, Math.min(100, isNaN(parsedFee) ? 0 : parsedFee));
    finalAgentId = databaseUser.id;

    // Self-healing owner lookup by email
    const existingOwners = await db
      .select()
      .from(users)
      .where(ilike(users.email, rawOwnerEmail));

    if (existingOwners.length > 0) {
      finalLandlordId = existingOwners[0].id;
    } else {
      const [pendingOwner] = await db.insert(users).values({
        clerkId: `pending_owner_${crypto.randomUUID()}`,
        email: rawOwnerEmail,
        fullName: ownerName,
        role: "landlord",
      }).returning();

      finalLandlordId = pendingOwner.id;
    }
  }

  const title = formData.get("title") as string;
  const location = formData.get("location") as string;
  const price = parseInt(formData.get("pricePerMonth") as string, 10);
  const description = formData.get("description") as string;
  
  const category = (formData.get("category") as string) || "Residential";
  const subType = (formData.get("subType") as string) || "Apartment";
  const imageUrl = formData.get("imageUrl") as string;

  let galleryUrls: string[] = [];
  const galleryData = formData.getAll("gallery");
  
  if (galleryData.length > 0) {
    if (galleryData.length === 1 && typeof galleryData[0] === "string" && galleryData[0].startsWith("[")) {
      try {
        galleryUrls = JSON.parse(galleryData[0]);
      } catch {
        galleryUrls = [galleryData[0]];
      }
    } else {
      galleryUrls = galleryData.map(val => val.toString());
    }
  }

  await db.insert(properties).values({
    landlordId: finalLandlordId,
    agentId: finalAgentId,
    agencyFeePercent,
    title,
    category,
    subType,
    location,
    pricePerMonth: price,
    description,
    imageUrl, 
    gallery: galleryUrls,
  });

  revalidatePath("/mgmt/properties/new");
  revalidatePath("/mgmt/dashboard");
  revalidatePath("/"); 
}

// --- 3. READ ACTION (For Landlord & Agent Dashboards) ---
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

    // Fetch properties owned by this user OR managed by this user as an agent
    const data = await db
      .select({
        id: properties.id,
        landlordId: properties.landlordId,
        agentId: properties.agentId,
        agencyFeePercent: properties.agencyFeePercent,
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

// --- 4. DELETE ACTION ---
export async function deleteProperty(propertyId: string) {
  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("Unauthorized");

  const existingUsers = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkUser.id));
    
  const currentUserId = existingUsers[0]?.id;
  if (!currentUserId) throw new Error("User not found");

  await db.delete(properties)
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

// --- 5. UPDATE ACTION ---
export async function updateProperty(
  propertyId: string, 
  formData: FormData
) {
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
    if (galleryData.length === 1 && typeof galleryData[0] === "string" && galleryData[0].startsWith("[")) {
      try {
        galleryUrls = JSON.parse(galleryData[0]);
      } catch {
        galleryUrls = [galleryData[0]];
      }
    } else {
      galleryUrls = galleryData.map(val => val.toString());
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

  await db.update(properties)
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

// --- 6. READ SINGLE ACTION (For the Edit Page) ---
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

// --- 7. TOGGLE STATUS ACTION (For the Availability Toggle) ---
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

  await db.update(properties)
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