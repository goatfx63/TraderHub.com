import { pgTable, serial, integer, numeric, varchar, timestamp, boolean } from "drizzle-orm/pg-core";
import { createSelectSchema } from "drizzle-zod";

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  accountType: varchar("account_type", { length: 20 }).default("demo"),
  symbol: varchar("symbol", { length: 20 }).notNull(),
  type: varchar("type", { length: 10 }).notNull(), // buy, sell
  volume: numeric("volume", { precision: 10, scale: 2 }).notNull(),
  orderType: varchar("order_type", { length: 20 }).notNull(), // limit, market, stop
  price: numeric("price", { precision: 15, scale: 5 }),
  takeProfit: numeric("take_profit", { precision: 15, scale: 5 }),
  stopLoss: numeric("stop_loss", { precision: 15, scale: 5 }),
  status: varchar("status", { length: 20 }).default("pending"), // pending, filled, cancelled, rejected
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  filledAt: timestamp("filled_at", { withTimezone: true }),
});

export const OrderSchema = createSelectSchema(ordersTable);
