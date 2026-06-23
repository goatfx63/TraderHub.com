import { pgTable, serial, integer, numeric, varchar, timestamp, text } from "drizzle-orm/pg-core";
import { createSelectSchema } from "drizzle-zod";

export const depositsTable = pgTable("deposits", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  amount: numeric("amount", { precision: 15, scale: 2 }).notNull(),
  method: varchar("method", { length: 50 }).notNull(), // "mpesa", "paypal", etc.
  phoneNumber: varchar("phone_number", { length: 20 }),
  status: varchar("status", { length: 20 }).default("pending"), // pending, completed, failed
  mpesaRequestId: varchar("mpesa_request_id", { length: 255 }),
  mpesaReceiptNumber: varchar("mpesa_receipt_number", { length: 255 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const DepositSchema = createSelectSchema(depositsTable);
