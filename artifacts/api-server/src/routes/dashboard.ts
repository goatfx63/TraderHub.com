import { Router } from "express";
import { db } from "@workspace/db";
import { tradesTable, walletsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { optionalAuth } from "../middleware/auth.js";

const router = Router();

router.get("/dashboard/stats", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.userId ?? 1;
    const accountType = (req.query["accountType"] as string) ?? "demo";

    const trades = await db.select().from(tradesTable)
      .where(and(eq(tradesTable.userId, userId), eq(tradesTable.accountType, accountType)));
    const wallet = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType))).limit(1);

    const openTrades = trades.filter((t) => t.status === "open");
    const closedTrades = trades.filter((t) => t.status === "closed");
    const winningTrades = closedTrades.filter((t) => (t.pnl ?? 0) > 0);
    const winRate = closedTrades.length > 0 ? (winningTrades.length / closedTrades.length) * 100 : 0;

    const totalPnl = closedTrades.reduce((acc, t) => acc + (t.pnl ?? 0), 0);
    const unrealizedPnl = openTrades.reduce((acc, t) => {
      const priceDiff = t.type === "buy" ? 0.002 * t.openPrice : -0.002 * t.openPrice;
      return acc + priceDiff * t.volume;
    }, 0);

    const balance = wallet[0]?.balance ?? 0;
    const equity = balance + unrealizedPnl;
    const todayTrades = closedTrades.filter((t) => {
      const d = new Date(t.closeTime ?? t.openTime);
      return d.toDateString() === new Date().toDateString();
    });
    const dailyPnl = todayTrades.reduce((acc, t) => acc + (t.pnl ?? 0), 0);

    res.json({
      totalBalance: balance, equity, accountType,
      profitLoss: totalPnl + unrealizedPnl,
      profitLossPercent: balance > 0 ? ((totalPnl + unrealizedPnl) / balance) * 100 : 0,
      openTrades: openTrades.length, winRate,
      totalTrades: trades.length, dailyPnl,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching dashboard stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/dashboard/activity", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.userId ?? 1;
    const accountType = (req.query["accountType"] as string) ?? "demo";
    const trades = await db.select().from(tradesTable)
      .where(and(eq(tradesTable.userId, userId), eq(tradesTable.accountType, accountType)))
      .limit(20);
    const activity = trades.map((t) => ({
      id: t.id,
      type: t.status === "closed" ? "trade_closed" : "trade_opened",
      description: `${t.type.toUpperCase()} ${t.volume} ${t.symbol} @ ${t.openPrice.toFixed(5)}`,
      timestamp: (t.closeTime ?? t.openTime).toISOString(),
      amount: t.pnl ?? null, symbol: t.symbol, pnl: t.pnl ?? null,
    }));
    res.json(activity);
  } catch (err) {
    req.log.error({ err }, "Error fetching activity");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
