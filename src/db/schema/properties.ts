import {
  pgTable,
  text,
  timestamp,
  uuid,
  integer,
  boolean,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./users";

export const properties = pgTable("properties", {
  id: uuid("id").defaultRandom().primaryKey(),
  landlordId: uuid("landlord_id")
    .references(() => users.id)
    .notNull(),
  agentId: uuid("agent_id").references(() => users.id),
  agencyFeePercent: integer("agency_fee_percent").default(0).notNull(),

  // Optional grouping for multi-unit buildings (e.g. "Sunrise Apartments", Door "A1")
  buildingName: text("building_name"),
  unitNumber: text("unit_number"),

  title: text("title").notNull(),
  description: text("description"),

  // Category & Sub-Type
  category: varchar("category", { length: 50 }).default("Residential").notNull(),
  subType: varchar("sub_type", { length: 50 }).notNull(),

  // Cloud Image Links
  imageUrl: text("image_url"),
  gallery: text("gallery").array(),

  pricePerMonth: integer("price_per_month").notNull(),
  location: text("location").notNull(),

  // Availability / Occupancy & Trust Verification flags
  isAvailable: boolean("is_available").default(true).notNull(),
  isVerified: boolean("is_verified").default(false).notNull(),

  createdAt: timestamp("created_at").defaultNow().notNull(),
});