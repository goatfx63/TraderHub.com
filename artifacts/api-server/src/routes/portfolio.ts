import { Router } from "express";
import { db } from "@workspace/db";
import { tradesTable, walletsTable } from "@workspace/db";

const router = Router();

router.get("/portfolio", async (req, res) => {
  try {
    const wallet = await db.select().from(walletsTable).limit(1);
    const trades = await db.select().from(tradesTable);
    const openTrades = trades.filter((t) => t.status === "open");
    const closedTrades = trades.filter((t) => t.status === "closed");

    const balance = wallet[0]?.balance ?? 10000;
    const unrealizedPnl = openTrades.reduce((acc, t) => {
      const drift = t.type === "buy" ? 0.002 * t.openPrice : -0.002 * t.openPrice;
      return acc + drift * t.volume;
    }, 0);
    const realizedPnl = closedTrades.reduce((acc, t) => acc + (t.pnl ?? 0), 0);
    const equity = balance + unrealizedPnl;
    const margin = openTrades.reduce((acc, t) => acc + t.openPrice * t.volume * 0.01, 0);
    const freeMargin = equity - margin;
    const marginLevel = margin > 0 ? (equity / margin) * 100 : 0;

    res.json({
      totalValue: equity,
      balance,
      equity,
      margin,
      freeMargin,
      marginLevel,
      unrealizedPnl,
      realizedPnl,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching portfolio");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/portfolio/positions", async (req, res) => {
  try {
    const trades = await db.select().from(tradesTable);
    const open = trades.filter((t) => t.status === "open");
    const positions = open.map((t) => {
      const drift = t.type === "buy" ? 1.002 : 0.998;
      const currentPrice = t.openPrice * drift;
      const pnl = t.type === "buy"
        ? (currentPrice - t.openPrice) * t.volume
        : (t.openPrice - currentPrice) * t.volume;
      const pnlPercent = (pnl / (t.openPrice * t.volume)) * 100;
      return {
        id: t.id,
        symbol: t.symbol,
        type: t.type,
        volume: t.volume,
        openPrice: t.openPrice,
        currentPrice,
        pnl,
        pnlPercent,
        openTime: t.openTime.toISOString(),
        swap: -0.12,
        commission: -0.5,
      };
    });
    res.json(positions);
  } catch (err) {
    req.log.error({ err }, "Error fetching positions");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
