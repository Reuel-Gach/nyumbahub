import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkId: text("clerk_id").unique(), // Nullable for unclaimed Shadow Profiles
  email: text("email").notNull(),
  fullName: text("full_name").notNull(),
  role: text("role")
    .$type<"tenant" | "landlord" | "agent" | "admin">()
    .default("landlord"),
  agencyName: text("agency_name"),
  phone: text("phone"),
  phoneNumber: text("phone_number"), // Normalized canonical format (2547XXXXXXXX)
  claimCode: text("claim_code").unique(), // 6-char invite/claim code
  createdAt: timestamp("created_at").defaultNow().notNull(),
});