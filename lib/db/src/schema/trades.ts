import { pgTable, serial, text, real, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tradesTable = pgTable("trades", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().default(1),
  accountType: text("account_type").notNull().default("demo"), // demo | real
  symbol: text("symbol").notNull(),
  type: text("type").notNull(), // buy, sell
  volume: real("volume").notNull(),
  openPrice: real("open_price").notNull(),
  closePrice: real("close_price"),
  status: text("status").notNull().default("open"), // open, closed
  pnl: real("pnl"),
  takeProfit: real("take_profit"),
  stopLoss: real("stop_loss"),
  openTime: timestamp("open_time").defaultNow().notNull(),
  closeTime: timestamp("close_time"),
});

export const insertTradeSchema = createInsertSchema(tradesTable).omit({ id: true, openTime: true, closeTime: true });
export type InsertTrade = z.infer<typeof insertTradeSchema>;
export type Trade = typeof tradesTable.$inferSelect;
