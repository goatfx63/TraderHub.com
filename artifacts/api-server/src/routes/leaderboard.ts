import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable, walletsTable, tradesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";

const router = Router();

function getTier(totalPnl: number): string {
  if (totalPnl >= 5000) return "diamond";
  if (totalPnl >= 2000) return "platinum";
  if (totalPnl >= 500)  return "gold";
  if (totalPnl >= 100)  return "silver";
  return "bronze";
}

router.get("/leaderboard", async (req, res) => {
  try {
    // Fetch all verified users
    const users = await db
      .select({
        id: usersTable.id,
        displayName: usersTable.displayName,
        username: usersTable.username,
        avatarUrl: usersTable.avatarUrl,
      })
      .from(usersTable)
      .where(eq(usersTable.isVerified, true));

    if (users.length === 0) {
      res.json([]); return;
    }

    // Fetch all wallets in one query
    const wallets = await db.select().from(walletsTable);

    // Fetch all closed trades in one query
    const closedTrades = await db
      .select({
        userId: tradesTable.userId,
        pnl: tradesTable.pnl,
        accountType: tradesTable.accountType,
      })
      .from(tradesTable)
      .where(eq(tradesTable.status, "closed"));

    // Compute per-user stats
    const entries = users.map((user) => {
      const userWallets = wallets.filter((w) => w.userId === user.id);
      const demoWallet  = userWallets.find((w) => w.accountType === "demo");
      const realWallet  = userWallets.find((w) => w.accountType === "real");

      // Total P&L = sum of pnl across ALL closed trades (demo + real)
      const userTrades = closedTrades.filter((t) => t.userId === user.id);
      const totalPnl = userTrades.reduce((sum, t) => sum + (t.pnl ?? 0), 0);
      const totalTrades = userTrades.length;
      const wins = userTrades.filter((t) => (t.pnl ?? 0) > 0).length;
      const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;

      // Return % based on demo starting balance ($10,000) + real deposits
      const totalDeposited = (demoWallet?.totalDeposited ?? 10000) + (realWallet?.totalDeposited ?? 0);
      const totalPnlPercent = totalDeposited > 0 ? (totalPnl / totalDeposited) * 100 : 0;

      return {
        userId: user.id,
        displayName: user.displayName,
        username: user.username,
        avatarUrl: user.avatarUrl ?? null,
        totalPnl: Math.round(totalPnl * 100) / 100,
        totalPnlPercent: Math.round(totalPnlPercent * 10) / 10,
        winRate: Math.round(winRate * 10) / 10,
        totalTrades,
        tier: getTier(totalPnl),
        // Demo + real combined current balance
        demoBalance: demoWallet?.balance ?? 0,
        realBalance: realWallet?.balance ?? 0,
      };
    });

    // Sort: active traders first (have trades), then by total P&L desc
    entries.sort((a, b) => {
      if (a.totalTrades === 0 && b.totalTrades > 0) return 1;
      if (b.totalTrades === 0 && a.totalTrades > 0) return -1;
      return b.totalPnl - a.totalPnl;
    });

    // Assign ranks
    const ranked = entries.map((e, i) => ({ ...e, rank: i + 1 }));

    res.json(ranked);
  } catch (err) {
    req.log.error({ err }, "Error fetching leaderboard");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
