import { db } from "@/db";
import { properties } from "@/db/schema/properties";
import { and, eq } from "drizzle-orm";

export async function autoVerifyPropertyByActivity(propertyId: string) {
  if (!propertyId) return;

  try {
    const [target] = await db
      .select({
        id: properties.id,
        landlordId: properties.landlordId,
        buildingName: properties.buildingName,
        isVerified: properties.isVerified,
      })
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);

    if (!target) return;

    if (target.buildingName) {
      await db
        .update(properties)
        .set({ isVerified: true })
        .where(
          and(
            eq(properties.landlordId, target.landlordId),
            eq(properties.buildingName, target.buildingName)
          )
        );
    } else if (!target.isVerified) {
      await db
        .update(properties)
        .set({ isVerified: true })
        .where(eq(properties.id, target.id));
    }
  } catch (error) {
    console.error("Failed to auto-verify property from activity:", error);
  }
}