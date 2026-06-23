import { pgTable, serial, text, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const marketsTable = pgTable("markets", {
  id: serial("id").primaryKey(),
  symbol: text("symbol").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(), // forex, crypto, stocks, commodities, indices
  price: real("price").notNull(),
  change24h: real("change24h").notNull().default(0),
  change24hPercent: real("change24h_percent").notNull().default(0),
  high24h: real("high24h").notNull(),
  low24h: real("low24h").notNull(),
  volume24h: real("volume24h").notNull().default(0),
  spread: real("spread").notNull().default(0.0001),
});

export const insertMarketSchema = createInsertSchema(marketsTable).omit({ id: true });
export type InsertMarket = z.infer<typeof insertMarketSchema>;
export type Market = typeof marketsTable.$inferSelect;
