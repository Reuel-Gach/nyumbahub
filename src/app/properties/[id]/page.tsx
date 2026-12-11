import React from "react";
import Link from "next/link";
import { db } from "@/db";
import { properties } from "@/db/schema/properties";
import { users } from "@/db/schema/users";
import { and, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import BuildingPropertyWorkspace, {
  BuildingUnitDetail,
} from "@/components/BuildingPropertyWorkspace";

export default async function PropertyDetailsPage({
  params,
}: {
  params: { id: string };
}) {
  const agentUser = alias(users, "agent_user");

  const result = await db
    .select({
      id: properties.id,
      title: properties.title,
      buildingName: properties.buildingName,
      unitNumber: properties.unitNumber,
      description: properties.description,
      pricePerMonth: properties.pricePerMonth,
      location: properties.location,
      isAvailable: properties.isAvailable,
      isVerified: properties.isVerified,
      createdAt: properties.createdAt,
      imageUrl: properties.imageUrl,
      gallery: properties.gallery,
      category: properties.category,
      subType: properties.subType,
      landlordId: properties.landlordId,
      landlordName: users.fullName,
      agentId: properties.agentId,
      agentName: agentUser.fullName,
      agencyName: agentUser.agencyName,
    })
    .from(properties)
    .leftJoin(users, eq(properties.landlordId, users.id))
    .leftJoin(agentUser, eq(properties.agentId, agentUser.id))
    .where(eq(properties.id, params.id))
    .limit(1);

  const property = result[0];

  if (!property) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center">
        <div className="bg-white p-6 rounded-xl shadow-xs border border-slate-200 max-w-sm w-full">
          <h1 className="text-lg font-bold text-slate-900 mb-1">
            Property Not Found
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mb-4">
            This listing may have been removed or is no longer available.
          </p>
          <Link
            href="/"
            className="inline-block px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg"
          >
            Back to Listings
          </Link>
        </div>
      </div>
    );
  }

  // Fetch all units in this building (both vacant and occupied) to show accurate room availability
  const rawBuildingUnits: BuildingUnitDetail[] = property.buildingName
    ? await db
        .select({
          id: properties.id,
          unitNumber: properties.unitNumber,
          title: properties.title,
          subType: properties.subType,
          pricePerMonth: properties.pricePerMonth,
          isAvailable: properties.isAvailable,
          isVerified: properties.isVerified,
          description: properties.description,
          imageUrl: properties.imageUrl,
          gallery: properties.gallery,
        })
        .from(properties)
        .where(
          and(
            eq(properties.buildingName, property.buildingName),
            eq(properties.landlordId, property.landlordId)
          )
        )
    : [
        {
          id: property.id,
          unitNumber: property.unitNumber,
          title: property.title,
          subType: property.subType,
          pricePerMonth: property.pricePerMonth,
          isAvailable: property.isAvailable,
          isVerified: property.isVerified,
          description: property.description,
          imageUrl: property.imageUrl,
          gallery: property.gallery,
        },
      ];

  const allBuildingUnits = [...rawBuildingUnits].sort((a, b) =>
    (a.unitNumber || a.title).localeCompare(b.unitNumber || b.title, undefined, {
      numeric: true,
      sensitivity: "base",
    })
  );

  const isPropertyVerified = Boolean(
    property.isVerified || allBuildingUnits.some((u) => u.isVerified)
  );

  const isManagedByAgent = Boolean(property.agentId);
  const managerDisplayName = isManagedByAgent
    ? property.agencyName || property.agentName || "Managing Agent"
    : property.landlordName || "Property Owner";
  const activeManagerId = property.agentId || property.landlordId;

  return (
    <BuildingPropertyWorkspace
      property={{
        id: property.id,
        title: property.title,
        buildingName: property.buildingName,
        unitNumber: property.unitNumber,
        description: property.description,
        pricePerMonth: property.pricePerMonth,
        location: property.location,
        isAvailable: property.isAvailable,
        isVerified: isPropertyVerified,
        createdAt: property.createdAt.toISOString(),
        imageUrl: property.imageUrl,
        gallery: property.gallery,
        category: property.category,
        subType: property.subType,
      }}
      allBuildingUnits={allBuildingUnits}
      managerDisplayName={managerDisplayName}
      isManagedByAgent={isManagedByAgent}
      activeManagerId={activeManagerId}
    />
  );
}