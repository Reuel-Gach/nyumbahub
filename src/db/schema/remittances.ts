import { pgTable, uuid, integer, varchar, timestamp, text } from "drizzle-orm/pg-core";
import { users } from "./users";
import { properties } from "./properties";

export const ownerRemittances = pgTable("owner_remittances", {
  id: uuid("id").defaultRandom().primaryKey(),

  // The Managing Agent disbursing the funds
  agentId: uuid("agent_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),

  // The Property Owner receiving the remittance
  landlordId: uuid("landlord_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),

  // Optional specific building/unit (nullable for multi-unit lump-sum payouts)
  propertyId: uuid("property_id").references(() => properties.id, {
    onDelete: "set null",
  }),

  amount: integer("amount").notNull(),
  remittanceDate: timestamp("remittance_date").defaultNow().notNull(),

  paymentMethod: varchar("payment_method", {
    enum: ["m-pesa", "bank_transfer", "cash"],
  })
    .default("m-pesa")
    .notNull(),

  // M-Pesa code or Bank EFT/RTGS reference (unique when provided)
  referenceNumber: varchar("reference_number", { length: 100 }).unique(),

  // e.g., "December 2026"
  periodLabel: varchar("period_label", { length: 100 }),
  notes: text("notes"),

  createdAt: timestamp("created_at").defaultNow().notNull(),
});