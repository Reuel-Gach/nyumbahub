import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  text,
  real,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import { properties } from "./properties";
import { leases } from "./leases";

export const utilityBills = pgTable(
  "utility_bills",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    leaseId: uuid("lease_id")
      .references(() => leases.id, { onDelete: "cascade" })
      .notNull(),
    propertyId: uuid("property_id")
      .references(() => properties.id, { onDelete: "cascade" })
      .notNull(),
    landlordId: uuid("landlord_id")
      .references(() => users.id)
      .notNull(),
    agentId: uuid("agent_id").references(() => users.id),

    // Calendar month key e.g. "2026-12"
    billingMonth: varchar("billing_month", { length: 7 }).notNull(),

    // Sub-meter readings (supports whole or decimal cubic-meter readings)
    previousReading: real("previous_reading").default(0).notNull(),
    currentReading: real("current_reading").default(0).notNull(),
    unitsConsumed: real("units_consumed").default(0).notNull(),
    ratePerUnit: integer("rate_per_unit").default(150).notNull(), // Ksh per unit/m³

    // Itemized monthly utility charges (KES)
    waterCharge: integer("water_charge").default(0).notNull(),
    garbageCharge: integer("garbage_charge").default(0).notNull(),
    otherCharges: integer("other_charges").default(0).notNull(),
    totalUtilityAmount: integer("total_utility_amount").default(0).notNull(),

    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    utilityLeaseMonthIdx: uniqueIndex("utility_lease_month_idx").on(
      table.leaseId,
      table.billingMonth
    ),
  })
);