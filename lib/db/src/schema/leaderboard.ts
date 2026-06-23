import { pgTable, serial, text, real, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const leaderboardTable = pgTable("leaderboard", {
  id: serial("id").primaryKey(),
  rank: integer("rank").notNull(),
  username: text("username").notNull(),
  displayName: text("display_name").notNull(),
  totalPnl: real("total_pnl").notNull(),
  totalPnlPercent: real("total_pnl_percent").notNull(),
  winRate: real("win_rate").notNull(),
  totalTrades: integer("total_trades").notNull(),
  country: text("country").notNull().default("US"),
  tier: text("tier").notNull().default("bronze"), // bronze, silver, gold, platinum, diamond
  avatarUrl: text("avatar_url"),
});

export const insertLeaderboardSchema = createInsertSchema(leaderboardTable).omit({ id: true });
export type InsertLeaderboard = z.infer<typeof insertLeaderboardSchema>;
export type LeaderboardEntry = typeof leaderboardTable.$inferSelect;
