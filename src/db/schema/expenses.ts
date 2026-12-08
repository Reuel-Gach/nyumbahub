import { pgTable, uuid, integer, varchar, timestamp, text, boolean } from "drizzle-orm/pg-core";
import { properties } from "./properties";
import { users } from "./users";

export const propertyExpenses = pgTable("property_expenses", {
  id: uuid("id").defaultRandom().primaryKey(),

  propertyId: uuid("property_id")
    .references(() => properties.id, { onDelete: "cascade" })
    .notNull(),

  loggedById: uuid("logged_by_id").references(() => users.id, {
    onDelete: "set null",
  }),

  category: varchar("category", {
    enum: [
      "plumbing",
      "electrical",
      "painting",
      "carpentry",
      "security",
      "cleaning",
      "utilities",
      "other",
    ],
  })
    .default("other")
    .notNull(),

  title: varchar("title", { length: 200 }).notNull(),
  amount: integer("amount").notNull(),
  expenseDate: timestamp("expense_date").defaultNow().notNull(),

  // M-Pesa transaction code or hardware shop receipt number
  receiptReference: varchar("receipt_reference", { length: 100 }),
  notes: text("notes"),

  // When true, subtracts directly from Net Owner Remittance
  deductFromOwner: boolean("deduct_from_owner").default(true).notNull(),

  createdAt: timestamp("created_at").defaultNow().notNull(),
});