import { Router } from "express";
import { db } from "@workspace/db";
import { tradesTable, walletsTable, transactionsTable, ordersTable } from "@workspace/db";
import { eq, and, gte, lte } from "drizzle-orm";
import { optionalAuth } from "../middleware/auth.js";
import { LIVE_PRICES } from "../ws/priceFeed.js";
import { logger } from "../lib/logger.js";

const router = Router();

// Advanced trade management with risk controls and real-time P&L

interface TradePosition {
  id: number;
  symbol: string;
  type: "buy" | "sell";
  volume: number;
  openPrice: number;
  currentPrice: number;
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  status: "open" | "closed" | "pending_close";
  marginUsed: number;
  riskLevel: "low" | "medium" | "high";
}

// GET /api/trades/positions — Get all open positions with real-time P&L
router.get("/trades/positions", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.userId ?? 1;
    const accountType = (req.query["accountType"] as string) ?? "demo";

    const trades = await db.select().from(tradesTable)
      .where(and(
        eq(tradesTable.userId, userId),
        eq(tradesTable.accountType, accountType),
        eq(tradesTable.status, "open")
      ));

    const positions: TradePosition[] = trades.map((trade) => {
      const currentPrice = LIVE_PRICES[trade.symbol] ?? trade.openPrice;
      const pnl = trade.type === "buy"
        ? (currentPrice - trade.openPrice) * trade.volume * 100000
        : (trade.openPrice - currentPrice) * trade.volume * 100000;
      const pnlPercent = (pnl / (trade.openPrice * trade.volume * 100000)) * 100;

      const riskLevel = Math.abs(pnlPercent) > 10 ? "high" : Math.abs(pnlPercent) > 5 ? "medium" : "low";

      return {
        id: trade.id,
        symbol: trade.symbol,
        type: trade.type,
        volume: trade.volume,
        openPrice: trade.openPrice,
        currentPrice,
        unrealizedPnl: Math.round(pnl * 100) / 100,
        unrealizedPnlPercent: Math.round(pnlPercent * 100) / 100,
        status: trade.status as "open" | "closed",
        marginUsed: (trade.openPrice * trade.volume * 100000) / 100,
        riskLevel,
      };
    });

    res.json(positions);
  } catch (err) {
    logger.error({ err }, "Error fetching positions");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/trades/orders — Create pending orders (limit, market, stop)
router.post("/trades/orders", optionalAuth, async (req, res): Promise<void> => {
  try {
    const {
      symbol,
      type,
      volume,
      orderType,
      price,
      takeProfit,
      stopLoss,
    } = req.body as {
      symbol: string;
      type: "buy" | "sell";
      volume: number;
      orderType: "limit" | "market" | "stop";
      price?: number;
      takeProfit?: number;
      stopLoss?: number;
    };
    const userId = req.user?.userId ?? 1;
    const accountType = (req.body.accountType as string) ?? "demo";

    if (!symbol || !type || !volume || !orderType) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }

    if (orderType !== "market" && !price) {
      res.status(400).json({ error: "Price required for non-market orders" });
      return;
    }

    const [order] = await db.insert(ordersTable).values({
      userId,
      accountType,
      symbol,
      type,
      volume,
      orderType,
      price: price ?? null,
      takeProfit: takeProfit ?? null,
      stopLoss: stopLoss ?? null,
      status: "pending",
    }).returning();

    res.status(201).json({
      id: order.id,
      symbol: order.symbol,
      type: order.type,
      volume: order.volume,
      orderType: order.orderType,
      price: order.price,
      takeProfit: order.takeProfit,
      stopLoss: order.stopLoss,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, "Error creating order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /api/trades/:id/close-with-validation — Close with SL/TP validation
router.patch("/trades/:id/close-with-validation", optionalAuth, async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.user?.userId ?? 1;

    const [trade] = await db.select().from(tradesTable)
      .where(and(eq(tradesTable.id, id), eq(tradesTable.userId, userId)));

    if (!trade) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }

    if (trade.status === "closed") {
      res.status(400).json({ error: "Trade already closed" });
      return;
    }

    const currentPrice = LIVE_PRICES[trade.symbol] ?? trade.openPrice;

    // Check stop loss
    if (trade.stopLoss) {
      const slHit = trade.type === "buy" ? currentPrice <= trade.stopLoss : currentPrice >= trade.stopLoss;
      if (slHit) {
        logger.info({ tradeId: id, price: currentPrice, stopLoss: trade.stopLoss }, "Stop loss hit");
      }
    }

    // Check take profit
    if (trade.takeProfit) {
      const tpHit = trade.type === "buy" ? currentPrice >= trade.takeProfit : currentPrice <= trade.takeProfit;
      if (tpHit) {
        logger.info({ tradeId: id, price: currentPrice, takeProfit: trade.takeProfit }, "Take profit hit");
      }
    }

    // Calculate P&L
    const pnl = trade.type === "buy"
      ? (currentPrice - trade.openPrice) * trade.volume * 100000
      : (trade.openPrice - currentPrice) * trade.volume * 100000;

    const [updated] = await db.update(tradesTable).set({
      status: "closed",
      closePrice: currentPrice,
      pnl: Math.round(pnl * 100) / 100,
      closeTime: new Date(),
    }).where(eq(tradesTable.id, id)).returning();

    // Update wallet
    const wallets = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, trade.accountType)))
      .limit(1);

    if (wallets[0]) {
      const wallet = wallets[0];
      const newBalance = wallet.balance + (Math.round(pnl * 100) / 100);
      await db.update(walletsTable).set({
        balance: newBalance,
        totalPnl: wallet.totalPnl + (Math.round(pnl * 100) / 100),
      }).where(eq(walletsTable.id, wallet.id));
    }

    res.json({
      id: updated.id,
      closePrice: updated.closePrice,
      pnl: updated.pnl,
      status: updated.status,
    });
  } catch (err) {
    logger.error({ err }, "Error closing trade");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/trades/portfolio-summary — Get portfolio stats and metrics
router.get("/trades/portfolio-summary", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.userId ?? 1;
    const accountType = (req.query["accountType"] as string) ?? "demo";

    const trades = await db.select().from(tradesTable)
      .where(and(eq(tradesTable.userId, userId), eq(tradesTable.accountType, accountType)));

    const openTrades = trades.filter((t) => t.status === "open");
    const closedTrades = trades.filter((t) => t.status === "closed");

    let totalUnrealizedPnl = 0;
    let totalRealizedPnl = 0;
    let winningTrades = 0;
    let losingTrades = 0;

    openTrades.forEach((trade) => {
      const currentPrice = LIVE_PRICES[trade.symbol] ?? trade.openPrice;
      const pnl = trade.type === "buy"
        ? (currentPrice - trade.openPrice) * trade.volume * 100000
        : (trade.openPrice - currentPrice) * trade.volume * 100000;
      totalUnrealizedPnl += pnl;
    });

    closedTrades.forEach((trade) => {
      if (trade.pnl) {
        totalRealizedPnl += trade.pnl;
        if (trade.pnl > 0) winningTrades++;
        else if (trade.pnl < 0) losingTrades++;
      }
    });

    const wallet = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType)))
      .limit(1);

    res.json({
      totalBalance: wallet[0]?.balance ?? 0,
      totalDeposited: wallet[0]?.totalDeposited ?? 0,
      totalPnl: wallet[0]?.totalPnl ?? 0,
      unrealizedPnl: Math.round(totalUnrealizedPnl * 100) / 100,
      realizedPnl: Math.round(totalRealizedPnl * 100) / 100,
      openTradesCount: openTrades.length,
      closedTradesCount: closedTrades.length,
      winRate: closedTrades.length > 0 ? ((winningTrades / closedTrades.length) * 100).toFixed(2) : "0",
      totalTrades: trades.length,
    });
  } catch (err) {
    logger.error({ err }, "Error fetching portfolio summary");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
