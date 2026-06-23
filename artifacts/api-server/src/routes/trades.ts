import { Router } from "express";
import { db } from "@workspace/db";
import { tradesTable, walletsTable, transactionsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { optionalAuth } from "../middleware/auth.js";
import { LIVE_PRICES } from "../ws/priceFeed.js";

const router = Router();

// Contract sizes per instrument (standard lot = 1)
const CONTRACT_SIZES: Record<string, number> = {
  EURUSD: 100000, GBPUSD: 100000, USDJPY: 100000,
  USDCHF: 100000, AUDUSD: 100000, USDCAD: 100000,
  XAUUSD: 100,   XAGUSD: 5000,   USOIL: 1000,
  BTCUSD: 1,     ETHUSD: 10,     XRPUSD: 10000,
  SOLUSD: 100,   ADAUSD: 10000,
  AAPL: 100,     TSLA: 100,      NVDA: 100,
  MSFT: 100,     AMZN: 100,
  SPX500: 50,    NAS100: 20,
};

// Base prices used for open price (WS updates in real-time, these are fallbacks)
const BASE_PRICES: Record<string, number> = {
  EURUSD: 1.08542, GBPUSD: 1.27831, USDJPY: 149.823,
  BTCUSD: 67432.5, ETHUSD: 3241.8,  XAUUSD: 2318.4,
  AAPL: 189.45,    TSLA: 248.12,    NVDA: 875.3,   SPX500: 5280.6,
  USDCHF: 0.90123, AUDUSD: 0.64523, XRPUSD: 0.5432,
  SOLUSD: 178.32,  ADAUSD: 0.4523,  MSFT: 415.23,  AMZN: 185.67,
  XAGUSD: 27.432,  USOIL: 78.43,    NAS100: 18432.5,
};

const MIN_LOT = 0.01;
const MAX_LOT = 100;

// GET /api/trades?accountType=demo|real
router.get("/trades", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.userId ?? 1;
    const accountType = (req.query["accountType"] as string) ?? "demo";
    const trades = await db.select().from(tradesTable)
      .where(and(eq(tradesTable.userId, userId), eq(tradesTable.accountType, accountType)))
      .orderBy(tradesTable.openTime);
    res.json(trades.map((t) => ({
      id: t.id, symbol: t.symbol, type: t.type, volume: t.volume,
      openPrice: t.openPrice, closePrice: t.closePrice ?? null,
      status: t.status, pnl: t.pnl ?? null, accountType: t.accountType,
      openTime: t.openTime.toISOString(), closeTime: t.closeTime?.toISOString() ?? null,
      takeProfit: t.takeProfit ?? null, stopLoss: t.stopLoss ?? null,
    })));
  } catch (err) {
    req.log.error({ err }, "Error fetching trades");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/trades — open a new trade
router.post("/trades", optionalAuth, async (req, res): Promise<void> => {
  try {
    const { symbol, type, volume, takeProfit, stopLoss, leverage = 100 } = req.body as {
      symbol: string; type: "buy" | "sell"; volume: number;
      takeProfit?: number; stopLoss?: number; leverage?: number;
    };
    const userId = req.user?.userId ?? 1;
    const accountType = (req.body.accountType as string) ?? "demo";

    // Validate inputs
    if (!symbol || !type || !volume) {
      res.status(400).json({ error: "symbol, type, and volume are required" }); return;
    }
    if (volume < MIN_LOT) {
      res.status(400).json({ error: `Minimum lot size is ${MIN_LOT}` }); return;
    }
    if (volume > MAX_LOT) {
      res.status(400).json({ error: `Maximum lot size is ${MAX_LOT}` }); return;
    }

    const openPrice = LIVE_PRICES[symbol] ?? BASE_PRICES[symbol] ?? 1.0;
    const contractSize = CONTRACT_SIZES[symbol] ?? 100000;
    const leverageValue = Math.max(1, Math.min(leverage, 1000));

    // Calculate margin required
    const notionalValue = volume * contractSize * openPrice;
    const marginRequired = notionalValue / leverageValue;

    // Check wallet has enough balance for margin
    const wallets = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType)))
      .limit(1);
    const wallet = wallets[0];
    if (!wallet) { res.status(400).json({ error: "Wallet not found" }); return; }
    if (wallet.balance < marginRequired) {
      res.status(400).json({
        error: `Insufficient margin. Required: $${marginRequired.toFixed(2)}, Available: $${wallet.balance.toFixed(2)}`,
      }); return;
    }

    const [trade] = await db.insert(tradesTable).values({
      userId, accountType, symbol, type, volume,
      openPrice: openPrice,
      takeProfit: takeProfit ?? null,
      stopLoss: stopLoss ?? null,
      status: "open",
    }).returning();

    res.status(201).json({
      id: trade.id, symbol: trade.symbol, type: trade.type, volume: trade.volume,
      openPrice: trade.openPrice, closePrice: null, status: trade.status,
      pnl: null, accountType: trade.accountType,
      openTime: trade.openTime.toISOString(), closeTime: null,
      takeProfit: trade.takeProfit ?? null, stopLoss: trade.stopLoss ?? null,
      leverage: leverageValue, marginRequired,
    });
  } catch (err) {
    req.log.error({ err }, "Error creating trade");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /api/trades/:id/close — close a trade with realistic simulated P&L
router.patch("/trades/:id/close", optionalAuth, async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.user?.userId ?? 1;
    const [trade] = await db.select().from(tradesTable)
      .where(and(eq(tradesTable.id, id), eq(tradesTable.userId, userId)));
    if (!trade) { res.status(404).json({ error: "Trade not found" }); return; }
    if (trade.status === "closed") { res.status(400).json({ error: "Trade already closed" }); return; }

    // Use live WS price if available, otherwise simulate with slight drift
    const liveClose = LIVE_PRICES[trade.symbol];
    const closePrice = liveClose ?? (() => {
      const winBias = trade.type === "buy" ? 0.62 : 0.58;
      const isWin = Math.random() < winBias;
      const driftPct = (isWin ? 1 : -1) * (0.0005 + Math.random() * 0.0035);
      return trade.openPrice * (1 + driftPct);
    })();
    const contractSize = CONTRACT_SIZES[trade.symbol] ?? 100000;

    const pnl = trade.type === "buy"
      ? (closePrice - trade.openPrice) * trade.volume * contractSize
      : (trade.openPrice - closePrice) * trade.volume * contractSize;

    // For forex pairs, convert to USD (simplified — assume USD quoted)
    // For all instruments we just use the raw pnl
    const pnlRounded = Math.round(pnl * 100) / 100;

    const [updated] = await db.update(tradesTable).set({
      status: "closed", closePrice, pnl: pnlRounded, closeTime: new Date(),
    }).where(eq(tradesTable.id, id)).returning();

    // Credit/debit wallet
    const wallets = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, trade.accountType)))
      .limit(1);
    if (wallets[0]) {
      const newBalance = Math.max(0, wallets[0].balance + pnlRounded);
      const newTotalPnl = wallets[0].totalPnl + pnlRounded;
      await db.update(walletsTable).set({ balance: newBalance, totalPnl: newTotalPnl })
        .where(eq(walletsTable.id, wallets[0].id));
      await db.insert(transactionsTable).values({
        walletId: wallets[0].id,
        type: pnlRounded >= 0 ? "trade_profit" : "trade_loss",
        amount: Math.abs(pnlRounded),
        description: `${trade.symbol} ${trade.type.toUpperCase()} ${trade.volume}L closed: ${pnlRounded >= 0 ? "+" : ""}$${pnlRounded.toFixed(2)}`,
        status: "completed",
      });
    }

    res.json({
      id: updated.id, symbol: updated.symbol, type: updated.type, volume: updated.volume,
      openPrice: updated.openPrice, closePrice: updated.closePrice ?? null, status: updated.status,
      pnl: updated.pnl ?? null, accountType: updated.accountType,
      openTime: updated.openTime.toISOString(), closeTime: updated.closeTime?.toISOString() ?? null,
      takeProfit: updated.takeProfit ?? null, stopLoss: updated.stopLoss ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Error closing trade");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
